import { useCallback, useEffect, useMemo, useState } from "react";
import { Eye, Plus, RefreshCw, ToggleLeft, ToggleRight, Trash2 } from "lucide-react";
import { AddTemplateModal } from "../../components/admin/AddTemplateModal";
import { apiService } from "../../services/api";
import type { DesignTemplateKind, DesignTemplateResponse } from "../../services/api";

export function AdminDesigns() {
  const [templates, setTemplates] = useState<DesignTemplateResponse[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [kindFilter, setKindFilter] = useState<"all" | DesignTemplateKind>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");

  const fetchTemplates = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await apiService.designTemplates.list({
        page_size: 200,
        include_inactive: 1,
      });
      setTemplates(response);
    } catch (error) {
      console.error("Failed to load design templates:", error);
      setTemplates([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchTemplates();
  }, [fetchTemplates]);

  const filteredTemplates = useMemo(() => {
    return templates.filter((template) => {
      const normalizedName = template.name.toLowerCase();
      const normalizedDescription = (template.description || "").toLowerCase();
      const query = searchTerm.trim().toLowerCase();
      const matchesQuery =
        query.length === 0 ||
        normalizedName.includes(query) ||
        normalizedDescription.includes(query);
      const matchesKind = kindFilter === "all" || template.template_kind === kindFilter;
      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "active" ? template.is_active : !template.is_active);

      return matchesQuery && matchesKind && matchesStatus;
    });
  }, [kindFilter, searchTerm, statusFilter, templates]);

  const handleToggleStatus = async (template: DesignTemplateResponse) => {
    try {
      const updated = await apiService.designTemplates.update(template.id, {
        is_active: !template.is_active,
      });
      setTemplates((prev) =>
        prev.map((entry) => (entry.id === template.id ? updated : entry)),
      );
    } catch (error) {
      console.error("Failed to update template status:", error);
    }
  };

  const handleDeleteTemplate = async (template: DesignTemplateResponse) => {
    const confirmed = window.confirm(
      `Delete "${template.name}"? This cannot be undone.`,
    );
    if (!confirmed) return;

    try {
      await apiService.designTemplates.delete(template.id);
      setTemplates((prev) => prev.filter((entry) => entry.id !== template.id));
    } catch (error) {
      console.error("Failed to delete template:", error);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Design Templates</h1>
          <p className="text-muted-foreground">
            Manage templates shown in Design Your Own.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void fetchTemplates()}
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
            Add Template
          </button>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <input
          type="text"
          value={searchTerm}
          onChange={(event) => setSearchTerm(event.target.value)}
          placeholder="Search template name..."
          className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none transition focus:border-primary focus:ring-1 focus:ring-primary"
        />
        <select
          value={kindFilter}
          onChange={(event) =>
            setKindFilter(event.target.value as "all" | DesignTemplateKind)
          }
          className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none transition focus:border-primary focus:ring-1 focus:ring-primary"
        >
          <option value="all">All Types</option>
          <option value="kst-design">KST Design</option>
          <option value="kst-pre-design">KST Pre-Design</option>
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
          <table className="w-full min-w-[900px]">
            <thead className="border-b border-border bg-muted/30">
              <tr>
                <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                  Template
                </th>
                <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                  Type
                </th>
                <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                  Product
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
                  <td colSpan={6} className="px-4 py-8 text-center text-sm text-muted-foreground">
                    Loading templates...
                  </td>
                </tr>
              ) : filteredTemplates.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-sm text-muted-foreground">
                    No templates found.
                  </td>
                </tr>
              ) : (
                filteredTemplates.map((template) => {
                  const preview = template.thumbnail_url || template.preview_url;

                  return (
                    <tr key={template.id} className="hover:bg-muted/20">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="h-12 w-12 overflow-hidden rounded-md border border-border bg-muted/30">
                            {preview ? (
                              <img
                                src={preview}
                                alt={template.name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-[10px] text-muted-foreground">
                                No image
                              </div>
                            )}
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-foreground">
                              {template.name}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {template.description || "No description"}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-full bg-zinc-100 px-2 py-1 text-xs font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                          {template.template_kind === "kst-design"
                            ? "KST Design"
                            : "KST Pre-Design"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm text-foreground">{template.product_type}</td>
                      <td className="px-4 py-3">
                        <span
                          className={[
                            "rounded-full px-2 py-1 text-xs font-semibold",
                            template.is_active
                              ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300"
                              : "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
                          ].join(" ")}
                        >
                          {template.is_active ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">
                        {new Date(template.updated_at).toLocaleString()}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          {preview ? (
                            <a
                              href={preview}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded-md border border-input px-2 py-1 text-xs transition hover:bg-muted"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              View
                            </a>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => void handleToggleStatus(template)}
                            className="inline-flex items-center gap-1 rounded-md border border-input px-2 py-1 text-xs transition hover:bg-muted"
                          >
                            {template.is_active ? (
                              <ToggleRight className="h-3.5 w-3.5 text-green-600" />
                            ) : (
                              <ToggleLeft className="h-3.5 w-3.5 text-amber-600" />
                            )}
                            {template.is_active ? "Deactivate" : "Activate"}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteTemplate(template)}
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

      <AddTemplateModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onTemplateSaved={() => {
          void fetchTemplates();
        }}
      />
    </div>
  );
}

export default AdminDesigns;
