import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, RefreshCw, ToggleLeft, ToggleRight, Trash2 } from "lucide-react";
import { AddElementModal } from "../../components/admin/AddElementModal";
import { apiService } from "../../services/api";
import type { DesignElementCategory, DesignElementResponse } from "../../services/api";

export function AdminDesigns() {
  const [elements, setElements] = useState<DesignElementResponse[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"all" | DesignElementCategory>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");

  const fetchElements = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await apiService.designElements.list({
        page_size: 200,
        include_inactive: 1,
      });
      setElements(response);
    } catch (error) {
      console.error("Failed to load design elements:", error);
      setElements([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchElements();
  }, [fetchElements]);

  const filteredElements = useMemo(() => {
    return elements.filter((element) => {
      const normalizedName = element.name.toLowerCase();
      const query = searchTerm.trim().toLowerCase();
      const matchesQuery = query.length === 0 || normalizedName.includes(query);
      const matchesCategory =
        categoryFilter === "all" || element.category === categoryFilter;
      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "active" ? element.is_active : !element.is_active);

      return matchesQuery && matchesCategory && matchesStatus;
    });
  }, [categoryFilter, elements, searchTerm, statusFilter]);

  const handleToggleStatus = async (element: DesignElementResponse) => {
    try {
      const updated = await apiService.designElements.update(element.id, {
        is_active: !element.is_active,
      });
      setElements((prev) =>
        prev.map((entry) => (entry.id === element.id ? updated : entry)),
      );
    } catch (error) {
      console.error("Failed to update element status:", error);
    }
  };

  const handleDeleteElement = async (element: DesignElementResponse) => {
    const confirmed = window.confirm(
      `Delete "${element.name}"? This cannot be undone.`,
    );
    if (!confirmed) return;

    try {
      await apiService.designElements.delete(element.id);
      setElements((prev) => prev.filter((entry) => entry.id !== element.id));
    } catch (error) {
      console.error("Failed to delete element:", error);
    }
  };

  const buildIconifySvgUrl = (iconifyIcon: string, colorHex: string): string => {
    const normalized = iconifyIcon.replace(":", "/");
    return `https://api.iconify.design/${normalized}.svg?width=512&height=512&color=${encodeURIComponent(colorHex)}`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Design Elements</h1>
          <p className="text-muted-foreground">
            Manage elements shown in the Design Your Own editor.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void fetchElements()}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-input px-4 py-2 text-sm font-medium text-foreground transition hover:bg-muted"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setIsCreateModalOpen(true)}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-zinc-800 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-100"
          >
            <Plus className="h-4 w-4" />
            Add Element
          </button>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <input
          type="text"
          value={searchTerm}
          onChange={(event) => setSearchTerm(event.target.value)}
          placeholder="Search element name..."
          className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none transition focus:border-primary focus:ring-1 focus:ring-primary"
        />
        <select
          value={categoryFilter}
          onChange={(event) =>
            setCategoryFilter(event.target.value as "all" | DesignElementCategory)
          }
          className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none transition focus:border-primary focus:ring-1 focus:ring-primary"
        >
          <option value="all">All Categories</option>
          <option value="icons">Icons</option>
          <option value="badges">Geo Badges</option>
          <option value="graphics">Graphics</option>
        </select>
        <select
          value={statusFilter}
          onChange={(event) =>
            setStatusFilter(event.target.value as "all" | "active" | "inactive")
          }
          className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none transition focus:border-primary focus:ring-1 focus:ring-primary"
        >
          <option value="all">All Status</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-border">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px]">
            <thead className="border-b border-border bg-muted/30">
              <tr>
                <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                  Element
                </th>
                <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                  Category
                </th>
                <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                  Status
                </th>
                <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                  Updated
                </th>
                <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-muted-foreground">
                    Loading elements...
                  </td>
                </tr>
              ) : filteredElements.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-muted-foreground">
                    No elements found.
                  </td>
                </tr>
              ) : (
                filteredElements.map((element) => {
                  const previewUrl = buildIconifySvgUrl(element.iconify_icon, "#d4d4d8");

                  return (
                    <tr key={element.id} className="hover:bg-muted/20">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-md border border-border bg-muted/30">
                            <img
                              src={previewUrl}
                              alt={element.name}
                              className="h-8 w-8 object-contain"
                            />
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-foreground">
                              {element.name}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {element.iconify_icon}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-full bg-zinc-100 px-2 py-1 text-xs font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                          {element.category === "icons"
                            ? "Icons"
                            : element.category === "badges"
                              ? "Geo Badges"
                              : "Graphics"}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={[
                            "rounded-full px-2 py-1 text-xs font-semibold",
                            element.is_active
                              ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300"
                              : "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
                          ].join(" ")}
                        >
                          {element.is_active ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">
                        {new Date(element.updated_at).toLocaleString()}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleToggleStatus(element)}
                            className="inline-flex items-center gap-1 rounded-md border border-input px-2 py-1 text-xs transition hover:bg-muted"
                          >
                            {element.is_active ? (
                              <ToggleRight className="h-3.5 w-3.5 text-green-600" />
                            ) : (
                              <ToggleLeft className="h-3.5 w-3.5 text-amber-600" />
                            )}
                            {element.is_active ? "Deactivate" : "Activate"}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteElement(element)}
                            className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2 py-1 text-xs text-red-700 transition hover:bg-red-50 dark:border-red-900/40 dark:text-red-300 dark:hover:bg-red-900/20"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <AddElementModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onElementSaved={() => {
          void fetchElements();
        }}
      />
    </div>
  );
}

export default AdminDesigns;
