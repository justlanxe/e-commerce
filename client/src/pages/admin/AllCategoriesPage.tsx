import { useCallback, useEffect, useState } from "react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Spinner } from "../../components/ui/Loading";
import {
  FolderOpen,
  Plus,
  Trash2,
  X,
  Package,
} from "lucide-react";
import AdminActionButton from "../../components/admin/AdminActionButton";
import api, { apiService } from "../../services/api";
import { queryClient } from "../../services/queryClient";
import ManageCategoryProductsModal from "../../components/admin/ManageCategoryProductsModal";

interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  image_url: string;
  is_active: boolean;
  display_order: number;
  product_count: number;
  created_at: string;
  updated_at: string;
}

interface CategoryFormData {
  name: string;
  description: string;
  image_url: string;
  is_active: boolean;
  display_order: number;
}

const sortCategories = (items: Category[]): Category[] => {
  return [...items].sort((a, b) => {
    const orderDiff = a.display_order - b.display_order;
    if (orderDiff !== 0) return orderDiff;
    return a.name.localeCompare(b.name);
  });
};

const getNextDisplayOrder = (items: Category[]): number => {
  if (items.length === 0) return 0;
  return Math.max(...items.map((category) => category.display_order)) + 1;
};

const AllCategoriesPage = () => {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Modal states
  const [showAddModal, setShowAddModal] = useState(false);
  const [showViewModal, setShowViewModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showManageModal, setShowManageModal] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(
    null,
  );

  // Form state
  const [formData, setFormData] = useState<CategoryFormData>({
    name: "",
    description: "",
    image_url: "",
    is_active: true,
    display_order: 0,
  });

  const [submitting, setSubmitting] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  // Fetch categories
  const fetchCategories = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await api.get("/categories/");
      const data = response.data;

      if (data && data.results) {
        setCategories(sortCategories(data.results));
      } else if (Array.isArray(data)) {
        setCategories(sortCategories(data));
      } else {
        setCategories([]);
      }
    } catch (err: unknown) {
      console.error("Failed to fetch categories", err);
      const fallback = "Unable to load categories";
      if (err && typeof err === "object") {
        const message = (err as { message?: string }).message;
        setError(message || fallback);
      } else {
        setError(fallback);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchCategories();
  }, [fetchCategories]);

  // Clear messages after 5 seconds
  useEffect(() => {
    if (error || success) {
      const timer = setTimeout(() => {
        setError(null);
        setSuccess(null);
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [error, success]);

  // Handle add category
  const handleAddClick = () => {
    setFormData({
      name: "",
      description: "",
      image_url: "",
      is_active: true,
      display_order: getNextDisplayOrder(categories),
    });
    setShowAddModal(true);
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!formData.name.trim()) {
      setError("Category name is required");
      return;
    }

    setSubmitting(true);

    try {
      const response = await api.post("/categories/", formData);
      setCategories((prev) => sortCategories([...prev, response.data]));
      queryClient.invalidateQueries({ queryKey: ["categories"] });
      setSuccess("Category added successfully");
      setShowAddModal(false);
      setFormData({
        name: "",
        description: "",
        image_url: "",
        is_active: true,
        display_order: 0,
      });
    } catch (err: unknown) {
      console.error("Failed to add category", err);
      if (err && typeof err === "object" && "response" in err) {
        const response = (err as { response?: { data?: unknown } }).response;
        const errorData = response?.data;
        if (errorData && typeof errorData === "object") {
          const errors = Object.entries(errorData)
            .map(([key, value]) => `${key}: ${value}`)
            .join(", ");
          setError(`Failed to add category: ${errors}`);
        } else {
          setError("Failed to add category");
        }
      } else {
        setError("Failed to add category");
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Handle edit category
  const handleEditClick = (category: Category) => {
    setSelectedCategory(category);
    setFormData({
      name: category.name,
      description: category.description,
      image_url: category.image_url || "",
      is_active: category.is_active,
      display_order: category.display_order,
    });
    setShowEditModal(true);
  };

  const handleViewClick = (category: Category) => {
    setSelectedCategory(category);
    setShowViewModal(true);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCategory) return;

    setError(null);

    if (!formData.name.trim()) {
      setError("Category name is required");
      return;
    }

    setSubmitting(true);

    try {
      const response = await api.patch(
        `/categories/${selectedCategory.slug}/`,
        formData,
      );
      setCategories((prev) =>
        sortCategories(
          prev.map((cat) =>
            cat.id === selectedCategory.id ? response.data : cat,
          ),
        ),
      );
      queryClient.invalidateQueries({ queryKey: ["categories"] });
      setSuccess("Category updated successfully");
      setShowEditModal(false);
      setSelectedCategory(null);
    } catch (err: unknown) {
      console.error("Failed to update category", err);
      if (err && typeof err === "object" && "response" in err) {
        const response = (err as { response?: { data?: unknown } }).response;
        const errorData = response?.data;
        if (errorData && typeof errorData === "object") {
          const errors = Object.entries(errorData)
            .map(([key, value]) => `${key}: ${value}`)
            .join(", ");
          setError(`Failed to update category: ${errors}`);
        } else {
          setError("Failed to update category");
        }
      } else {
        setError("Failed to update category");
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Handle delete category
  const handleDeleteClick = (category: Category) => {
    setSelectedCategory(category);
    setShowDeleteModal(true);
  };

  const handleDeleteConfirm = async () => {
    if (!selectedCategory) return;

    setSubmitting(true);
    setError(null);

    try {
      await api.delete(`/categories/${selectedCategory.slug}/`);
      setCategories((prev) =>
        sortCategories(prev.filter((cat) => cat.id !== selectedCategory.id)),
      );
      queryClient.invalidateQueries({ queryKey: ["categories"] });
      setSuccess("Category deleted successfully");
      setShowDeleteModal(false);
      setSelectedCategory(null);
    } catch (err: unknown) {
      console.error("Failed to delete category", err);
      if (err && typeof err === "object" && "response" in err) {
        const response = (err as { response?: { data?: unknown } }).response;
        const errorData = response?.data;
        if (errorData && typeof errorData === "object" && "error" in errorData) {
          setError(`Failed to delete category: ${errorData.error}`);
        } else {
          setError("Failed to delete category");
        }
      } else {
        setError("Failed to delete category");
      }
      setShowDeleteModal(false);
      setSelectedCategory(null);
    } finally {
      setSubmitting(false);
    }
  };

  const handleManageClick = (category: Category) => {
    setSelectedCategory(category);
    setShowManageModal(true);
  };

  const handleCloseModal = () => {
    setShowAddModal(false);
    setShowViewModal(false);
    setShowEditModal(false);
    setShowDeleteModal(false);
    setShowManageModal(false);
    setSelectedCategory(null);
    setFormData({
      name: "",
      description: "",
      image_url: "",
      is_active: true,
      display_order: 0,
    });
  };

  const handleCategoryImageUpload = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      setError("Please select a valid image file.");
      return;
    }

    const maxSizeBytes = 5 * 1024 * 1024;
    if (file.size > maxSizeBytes) {
      setError("Image must be 5MB or smaller.");
      return;
    }

    setUploadingImage(true);
    setUploadProgress(0);
    setError(null);

    try {
      const response = await apiService.uploadCategoryImage(file, (progress) => {
        setUploadProgress(progress);
      });
      const uploadedUrl =
        typeof response?.image_url === "string" ? response.image_url : "";

      if (!uploadedUrl) {
        setError("Upload succeeded but no image URL was returned.");
        return;
      }

      setFormData((prev) => ({ ...prev, image_url: uploadedUrl }));
      setSuccess("Category image uploaded.");
    } catch (err: unknown) {
      console.error("Failed to upload category image", err);
      const maybeResponse =
        err && typeof err === "object" && "response" in err
          ? (err as { response?: { data?: unknown } }).response
          : undefined;
      const responseData = maybeResponse?.data;
      const backendError =
        responseData &&
        typeof responseData === "object" &&
        "error" in responseData &&
        typeof (responseData as { error?: unknown }).error === "string"
          ? (responseData as { error: string }).error
          : null;

      setError(backendError || "Failed to upload category image.");
    } finally {
      setUploadingImage(false);
      setUploadProgress(0);
    }
  };

  const orderedCategories = sortCategories(categories);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Categories</h1>
          <p className="text-muted-foreground">
            Manage product categories and their organization.
          </p>
        </div>
        <div className="flex gap-3">
          <Button variant="default" onClick={handleAddClick}>
            <Plus className="mr-2 h-4 w-4" />
            Add Category
          </Button>
        </div>
      </div>

      {/* Messages */}
      {error ? (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-destructive">
          {error}
        </div>
      ) : null}
      {success ? (
        <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-emerald-700">
          {success}
        </div>
      ) : null}

      {/* Categories Table */}
      <section className="bg-card/95 backdrop-blur-md rounded-2xl border border-border/50 shadow-xl overflow-hidden">
        <div className="p-8 border-b border-border/50 bg-gradient-to-r from-primary/5 to-transparent">
          <div className="space-y-2">
            <h2 className="text-2xl font-bold text-foreground flex items-center gap-3">
              <FolderOpen className="w-6 h-6 text-primary" />
              Categories Management
            </h2>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Manage category catalog, ordering, and availability.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-3 px-6 py-16 text-muted-foreground">
            <Spinner size="md" />
            <span>Loading categories...</span>
          </div>
        ) : categories.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <FolderOpen className="mx-auto h-12 w-12 text-muted-foreground/50" />
            <p className="mt-4 text-muted-foreground">No categories found.</p>
            <Button onClick={handleAddClick} className="mt-4" size="sm">
              Add your first category
            </Button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-muted/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-6 py-4">Name</th>
                  <th className="px-6 py-4">Description</th>
                  <th className="px-6 py-4 text-center">Products</th>
                  <th className="px-6 py-4 text-center">Status</th>
                  <th className="px-6 py-4 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/80">
                {orderedCategories.map((category) => (
                  <tr key={category.id} className="bg-card hover:bg-muted/30">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 overflow-hidden rounded-lg bg-primary/10">
                          {category.image_url ? (
                            <img
                              src={category.image_url}
                              alt={category.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center">
                              <FolderOpen className="h-5 w-5 text-primary" />
                            </div>
                          )}
                        </div>
                        <div>
                          <p className="font-medium text-foreground">
                            {category.name}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            /{category.slug}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 max-w-xs">
                      <p className="text-muted-foreground truncate">
                        {category.description || "—"}
                      </p>
                    </td>
                    <td className="px-6 py-4 text-center">
                      <div className="flex items-center justify-center gap-2">
                        <Package className="h-4 w-4 text-muted-foreground" />
                        <span className="font-medium text-foreground">
                          {category.product_count}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-center">
                      <span
                        className={`inline-flex items-center justify-center rounded-full px-3 py-1 text-xs font-medium ${
                          category.is_active
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"
                            : "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-400"
                        }`}
                      >
                        {category.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center justify-center gap-2">
                        <AdminActionButton variant="view" onClick={() => handleViewClick(category)} title="View category" />
                        <AdminActionButton variant="manage" onClick={() => handleManageClick(category)} title="Manage products" />
                        <AdminActionButton variant="edit" onClick={() => handleEditClick(category)} title="Edit category" />
                        <AdminActionButton variant="delete" onClick={() => handleDeleteClick(category)} title="Delete category" />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Add Category Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 !m-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={handleCloseModal}
        >
          <div
            className="w-full max-w-2xl rounded-2xl border border-border bg-card shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-border bg-gradient-to-r from-primary/5 to-transparent p-6">
              <div className="space-y-1">
                <h2 className="text-2xl font-bold text-foreground">
                  Add New Category
                </h2>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Create a new product category for your store
                </p>
              </div>
              <button
                onClick={handleCloseModal}
                className="rounded-xl p-3 text-muted-foreground transition-all duration-200 hover:scale-105 hover:bg-muted/80 hover:text-foreground"
                title="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleAddSubmit} className="space-y-6 p-6">
              <div className="space-y-4">
                <div>
                  <label className="mb-2 block text-sm font-medium text-foreground">
                    Category Name *
                  </label>
                  <Input
                    value={formData.name}
                    onChange={(e) =>
                      setFormData({ ...formData, name: e.target.value })
                    }
                    placeholder="e.g., Stickers, Posters"
                    required
                    disabled={submitting}
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-foreground">
                    Description
                  </label>
                  <textarea
                    value={formData.description}
                    onChange={(e) =>
                      setFormData({ ...formData, description: e.target.value })
                    }
                    placeholder="Brief description of this category"
                    rows={3}
                    disabled={submitting}
                    className="w-full rounded-xl border border-input bg-background px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 disabled:opacity-50"
                  />
                </div>

                <div className="space-y-3 rounded-xl border border-border/70 bg-muted/30 p-4">
                  <p className="text-sm font-medium text-foreground">Category Image</p>

                  <div>
                    <label className="mb-2 block text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Option 1: Image URL
                    </label>
                    <Input
                      value={formData.image_url}
                      onChange={(e) =>
                        setFormData({ ...formData, image_url: e.target.value })
                      }
                      placeholder="https://example.com/category-image.jpg"
                      disabled={submitting || uploadingImage}
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Option 2: Upload File
                    </label>
                    <Input
                      type="file"
                      accept="image/*"
                      disabled={submitting || uploadingImage}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) {
                          void handleCategoryImageUpload(file);
                        }
                        event.currentTarget.value = "";
                      }}
                    />
                    <p className="mt-2 text-xs text-muted-foreground">
                      JPG, PNG, WEBP up to 5MB.
                    </p>
                    {uploadingImage ? (
                      <div className="mt-3">
                        <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                          <div
                            className="h-full bg-primary transition-all duration-200"
                            style={{ width: `${Math.max(uploadProgress, 6)}%` }}
                          />
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Uploading image... {uploadProgress}%
                        </p>
                      </div>
                    ) : null}
                  </div>

                  {formData.image_url ? (
                    <div className="rounded-lg border border-border bg-card p-3">
                      <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        Preview
                      </p>
                      <img
                        src={formData.image_url}
                        alt="Category preview"
                        className="h-28 w-full rounded-md object-cover"
                      />
                    </div>
                  ) : null}
                </div>

                <div className="grid grid-cols-1 gap-4">
                  <div>
                    <label className="mb-2 block text-sm font-medium text-foreground">
                      Status
                    </label>
                    <select
                      value={formData.is_active ? "active" : "inactive"}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          is_active: e.target.value === "active",
                        })
                      }
                      disabled={submitting}
                      title="Category status"
                      className="w-full rounded-xl border border-input bg-background px-4 py-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 disabled:opacity-50"
                    >
                      <option value="active">Active</option>
                      <option value="inactive">Inactive</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Modal Actions */}
              <div className="flex justify-end gap-3 border-t border-border pt-6">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleCloseModal}
                  disabled={submitting}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting || uploadingImage}>
                  {submitting ? (
                    <>
                      <Spinner size="sm" />
                      <span className="ml-2">Adding...</span>
                    </>
                  ) : uploadingImage ? (
                    <>
                      <Spinner size="sm" />
                      <span className="ml-2">Uploading image...</span>
                    </>
                  ) : (
                    "Add Category"
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Category Modal */}
      {showViewModal && selectedCategory && (
        <div
          className="fixed inset-0 !m-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={handleCloseModal}
        >
          <div
            className="w-full max-w-xl rounded-2xl border border-border bg-card shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-border bg-gradient-to-r from-primary/5 to-transparent p-6">
              <div className="space-y-1">
                <h2 className="text-2xl font-bold text-foreground">View Category</h2>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Category details and current catalog status
                </p>
              </div>
              <button
                onClick={handleCloseModal}
                className="rounded-xl p-3 text-muted-foreground transition-all duration-200 hover:scale-105 hover:bg-muted/80 hover:text-foreground"
                title="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="flex items-center gap-4">
                <div className="h-16 w-16 overflow-hidden rounded-lg bg-primary/10 border border-border">
                  {selectedCategory.image_url ? (
                    <img
                      src={selectedCategory.image_url}
                      alt={selectedCategory.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <FolderOpen className="h-6 w-6 text-primary" />
                    </div>
                  )}
                </div>
                <div>
                  <p className="text-lg font-semibold text-foreground">{selectedCategory.name}</p>
                  <p className="text-xs text-muted-foreground">/{selectedCategory.slug}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div className="rounded-lg border border-border p-3">
                  <p className="text-muted-foreground text-xs">Description</p>
                  <p className="font-medium text-foreground mt-1">{selectedCategory.description || "-"}</p>
                </div>
                <div className="rounded-lg border border-border p-3">
                  <p className="text-muted-foreground text-xs">Products</p>
                  <p className="font-medium text-foreground mt-1">{selectedCategory.product_count}</p>
                </div>
                <div className="rounded-lg border border-border p-3">
                  <p className="text-muted-foreground text-xs">Display Order</p>
                  <p className="font-medium text-foreground mt-1">{selectedCategory.display_order}</p>
                </div>
                <div className="rounded-lg border border-border p-3">
                  <p className="text-muted-foreground text-xs">Status</p>
                  <p className="font-medium text-foreground mt-1">{selectedCategory.is_active ? "Active" : "Inactive"}</p>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 border-t border-border p-6">
              <Button type="button" variant="outline" onClick={handleCloseModal}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Category Modal */}
      {showEditModal && selectedCategory && (
        <div
          className="fixed inset-0 !m-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={handleCloseModal}
        >
          <div
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-border bg-card shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-border bg-gradient-to-r from-primary/5 to-transparent p-6">
              <div className="space-y-1">
                <h2 className="text-2xl font-bold text-foreground">
                  Edit Category
                </h2>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Update category information and settings
                </p>
              </div>
              <button
                onClick={handleCloseModal}
                className="rounded-xl p-3 text-muted-foreground transition-all duration-200 hover:scale-105 hover:bg-muted/80 hover:text-foreground"
                title="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleEditSubmit} className="space-y-6 p-6">
              <div className="space-y-4">
                <div>
                  <label className="mb-2 block text-sm font-medium text-foreground">
                    Category Name *
                  </label>
                  <Input
                    value={formData.name}
                    onChange={(e) =>
                      setFormData({ ...formData, name: e.target.value })
                    }
                    placeholder="e.g., Stickers, Posters"
                    required
                    disabled={submitting}
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-foreground">
                    Description
                  </label>
                  <textarea
                    value={formData.description}
                    onChange={(e) =>
                      setFormData({ ...formData, description: e.target.value })
                    }
                    placeholder="Brief description of this category"
                    rows={3}
                    disabled={submitting}
                    className="w-full rounded-xl border border-input bg-background px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 disabled:opacity-50"
                  />
                </div>

                <div className="space-y-3 rounded-xl border border-border/70 bg-muted/30 p-4">
                  <p className="text-sm font-medium text-foreground">Category Image</p>

                  <div>
                    <label className="mb-2 block text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Option 1: Image URL
                    </label>
                    <Input
                      value={formData.image_url}
                      onChange={(e) =>
                        setFormData({ ...formData, image_url: e.target.value })
                      }
                      placeholder="https://example.com/category-image.jpg"
                      disabled={submitting || uploadingImage}
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Option 2: Upload File
                    </label>
                    <Input
                      type="file"
                      accept="image/*"
                      disabled={submitting || uploadingImage}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) {
                          void handleCategoryImageUpload(file);
                        }
                        event.currentTarget.value = "";
                      }}
                    />
                    <p className="mt-2 text-xs text-muted-foreground">
                      JPG, PNG, WEBP up to 10MB.
                    </p>
                  </div>

                  {formData.image_url ? (
                    <div className="rounded-lg border border-border bg-card p-3">
                      <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        Preview
                      </p>
                      <div className="flex items-center gap-3">
                        <img
                          src={formData.image_url}
                          alt="Category preview"
                          className="h-16 w-16 rounded-md border border-border object-cover"
                        />
                        <p className="text-xs text-muted-foreground">
                          Small thumbnail preview
                        </p>
                      </div>
                    </div>
                  ) : null}
                </div>

                <div className="grid grid-cols-1 gap-4">
                  <div>
                    <label className="mb-2 block text-sm font-medium text-foreground">
                      Status
                    </label>
                    <select
                      value={formData.is_active ? "active" : "inactive"}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          is_active: e.target.value === "active",
                        })
                      }
                      disabled={submitting}
                      title="Category status"
                      className="w-full rounded-xl border border-input bg-background px-4 py-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 disabled:opacity-50"
                    >
                      <option value="active">Active</option>
                      <option value="inactive">Inactive</option>
                    </select>
                  </div>
                </div>

                <div className="rounded-lg bg-muted/50 p-4">
                  <p className="text-sm text-muted-foreground">
                    <span className="font-medium">Slug:</span> /{selectedCategory.slug}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    <span className="font-medium">Products:</span>{" "}
                    {selectedCategory.product_count}
                  </p>
                </div>
              </div>

              {/* Modal Actions */}
              <div className="flex justify-end gap-3 border-t border-border pt-6">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleCloseModal}
                  disabled={submitting}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting || uploadingImage}>
                  {submitting ? (
                    <>
                      <Spinner size="sm" />
                      <span className="ml-2">Updating...</span>
                    </>
                  ) : uploadingImage ? (
                    <>
                      <Spinner size="sm" />
                      <span className="ml-2">Uploading image...</span>
                    </>
                  ) : (
                    "Update Category"
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteModal && selectedCategory && (
        <div
          className="fixed inset-0 !m-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={handleCloseModal}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-100 dark:bg-red-900/30">
              <Trash2 className="h-6 w-6 text-red-600" />
            </div>

            <h2 className="mb-2 text-xl font-bold text-foreground">
              Delete Category
            </h2>
            <p className="mb-4 text-sm text-muted-foreground">
              Are you sure you want to delete the category "
              <span className="font-medium text-foreground">
                {selectedCategory.name}
              </span>
              "?
            </p>

            {selectedCategory.product_count > 0 && (
              <div className="mb-4 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3">
                <p className="text-sm text-amber-700 dark:text-amber-400">
                  ⚠️ This category has {selectedCategory.product_count}{" "}
                  {selectedCategory.product_count === 1 ? "product" : "products"}.
                  You cannot delete a category with existing products.
                </p>
              </div>
            )}

            <div className="flex justify-end gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={handleCloseModal}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={handleDeleteConfirm}
                disabled={submitting || selectedCategory.product_count > 0}
                className="bg-red-600 text-white hover:bg-red-700"
              >
                {submitting ? (
                  <>
                    <Spinner size="sm" />
                    <span className="ml-2">Deleting...</span>
                  </>
                ) : (
                  "Delete"
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
      {/* Manage Products Modal */}
      {showManageModal && selectedCategory && (
        <ManageCategoryProductsModal
          category={selectedCategory}
          allCategories={categories}
          onClose={handleCloseModal}
          onUpdate={() => void fetchCategories()}
        />
      )}
    </div>
  );
};

export default AllCategoriesPage;
