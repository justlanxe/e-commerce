import { useCallback, useEffect, useMemo, useState } from "react";
import { Image as ImageIcon, Plus, RefreshCw, ToggleLeft, ToggleRight, Trash2 } from "lucide-react";
import { AddElementModal } from "../../components/admin/AddElementModal";
import { ReadyMadeTemplateBuilder } from "../../components/admin/ReadyMadeTemplateBuilder";
import AdminSearchFilterBar from "../../components/admin/AdminSearchFilterBar";
import type { FilterRow } from "../../components/admin/AdminSearchFilterBar";
import AdminPagination from "../../components/admin/AdminPagination";
import { apiService } from "../../services/api";
import type { DesignElementResponse, DesignTemplateResponse } from "../../services/api";

const ITEMS_PER_PAGE = 20;

type AdminDesignsTab = "elements" | "ready-made";

export function AdminDesigns() {
  const [activeTab, setActiveTab] = useState<AdminDesignsTab>("ready-made");

  // -- Elements state --
  const [elements, setElements] = useState<DesignElementResponse[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");

  // Pagination state
  const [elPage, setElPage] = useState(1);
  const [rmPage, setRmPage] = useState(1);

  // -- Ready-Made state --
  const [readyMadeTemplates, setReadyMadeTemplates] = useState<DesignTemplateResponse[]>([]);
  const [isLoadingReadyMade, setIsLoadingReadyMade] = useState(false);
  const [showReadyMadeBuilder, setShowReadyMadeBuilder] = useState(false);
  const [rmSearchTerm, setRmSearchTerm] = useState("");
  const [rmStatusFilter, setRmStatusFilter] = useState<"all" | "active" | "inactive">("all");

  // -- Element fetch --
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

  // -- Ready-Made fetch --
  const fetchReadyMade = useCallback(async () => {
    setIsLoadingReadyMade(true);
    try {
      const response = await apiService.designTemplates.list({
        page_size: 200,
        template_kind: "kst-ready-made",
        include_inactive: 1,
      });
      setReadyMadeTemplates(response);
    } catch (error) {
      console.error("Failed to load ready-made templates:", error);
      setReadyMadeTemplates([]);
    } finally {
      setIsLoadingReadyMade(false);
    }
  }, []);

  useEffect(() => {
    void fetchElements();
    void fetchReadyMade();
  }, [fetchElements, fetchReadyMade]);

  const filteredElements = useMemo(() => {
    return elements.filter((element) => {
      const normalizedName = element.name.toLowerCase();
      const query = searchTerm.trim().toLowerCase();
      const matchesQuery = query.length === 0 || normalizedName.includes(query);
      const matchesCategory = true;
      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "active" ? element.is_active : !element.is_active);

      return matchesQuery && matchesCategory && matchesStatus;
    });
  }, [elements, searchTerm, statusFilter]);

  const filteredReadyMade = useMemo(() => {
    return readyMadeTemplates.filter((tpl) => {
      const query = rmSearchTerm.trim().toLowerCase();
      const matchesQuery = query.length === 0 || tpl.name.toLowerCase().includes(query);
      const matchesStatus =
        rmStatusFilter === "all" ||
        (rmStatusFilter === "active" ? tpl.is_active : !tpl.is_active);
      return matchesQuery && matchesStatus;
    });
  }, [readyMadeTemplates, rmSearchTerm, rmStatusFilter]);

  // Reset page when filters change
  useEffect(() => { setElPage(1); }, [searchTerm, statusFilter]);
  useEffect(() => { setRmPage(1); }, [rmSearchTerm, rmStatusFilter]);

  // Paginated slices
  const elTotalPages = Math.max(1, Math.ceil(filteredElements.length / ITEMS_PER_PAGE));
  const paginatedElements = useMemo(() => {
    const start = (elPage - 1) * ITEMS_PER_PAGE;
    return filteredElements.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredElements, elPage]);

  const rmTotalPages = Math.max(1, Math.ceil(filteredReadyMade.length / ITEMS_PER_PAGE));
  const paginatedReadyMade = useMemo(() => {
    const start = (rmPage - 1) * ITEMS_PER_PAGE;
    return filteredReadyMade.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredReadyMade, rmPage]);

  // Filter row configs
  const elFilterRows: FilterRow[] = useMemo(() => [
    {
      key: "status",
      label: "Status",
      options: [
        { value: "all", label: "All" },
        { value: "active", label: "Active" },
        { value: "inactive", label: "Inactive" },
      ],
      value: statusFilter,
      onChange: (v: string) => setStatusFilter(v as "all" | "active" | "inactive"),
      resetValue: "all",
    },
  ], [statusFilter]);

  const rmFilterRows: FilterRow[] = useMemo(() => [
    {
      key: "status",
      label: "Status",
      options: [
        { value: "all", label: "All" },
        { value: "active", label: "Active" },
        { value: "inactive", label: "Inactive" },
      ],
      value: rmStatusFilter,
      onChange: (v: string) => setRmStatusFilter(v as "all" | "active" | "inactive"),
      resetValue: "all",
    },
  ], [rmStatusFilter]);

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

  const handleToggleReadyMade = async (tpl: DesignTemplateResponse) => {
    try {
      const updated = await apiService.designTemplates.update(tpl.id, {
        is_active: !tpl.is_active,
      });
      setReadyMadeTemplates((prev) =>
        prev.map((entry) => (entry.id === tpl.id ? updated : entry)),
      );
    } catch (error) {
      console.error("Failed to update ready-made template status:", error);
    }
  };

  const handleDeleteReadyMade = async (tpl: DesignTemplateResponse) => {
    const confirmed = window.confirm(
      `Delete "${tpl.name}"? This cannot be undone.`,
    );
    if (!confirmed) return;

    try {
      await apiService.designTemplates.delete(tpl.id);
      setReadyMadeTemplates((prev) => prev.filter((entry) => entry.id !== tpl.id));
    } catch (error) {
      console.error("Failed to delete ready-made template:", error);
    }
  };

  const buildIconifySvgUrl = (iconifyIcon: string, colorHex: string): string => {
    const normalized = iconifyIcon.replace(":", "/");
    return `https://api.iconify.design/${normalized}.svg?width=512&height=512&color=${encodeURIComponent(colorHex)}`;
  };

  // -- Ready-Made Builder inline view --
  if (showReadyMadeBuilder) {
    return (
      <ReadyMadeTemplateBuilder
        onClose={() => setShowReadyMadeBuilder(false)}
        onSaved={() => void fetchReadyMade()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Elements</h1>
          <p className="text-muted-foreground">
            Manage graphics and ready-made designs shown in the editor.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (activeTab === "elements") void fetchElements();
              else void fetchReadyMade();
            }}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-input px-4 py-2 text-sm font-medium text-foreground transition hover:bg-muted"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
          {activeTab === "elements" ? (
            <button
              type="button"
              onClick={() => setIsCreateModalOpen(true)}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-zinc-800 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-100"
            >
              <Plus className="h-4 w-4" />
              Add Element
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowReadyMadeBuilder(true)}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-zinc-800 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-100"
            >
              <Plus className="h-4 w-4" />
              Create Ready-Made
            </button>
          )}
        </div>
      </div>

      {/* Tab switcher */}
      <div className="flex gap-2 border-b border-border">
        <button
          type="button"
          onClick={() => setActiveTab("ready-made")}
          className={`px-4 py-2 text-sm font-medium transition-colors ${
            activeTab === "ready-made"
              ? "border-b-2 border-primary text-foreground"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Ready-Made
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("elements")}
          className={`px-4 py-2 text-sm font-medium transition-colors ${
            activeTab === "elements"
              ? "border-b-2 border-primary text-foreground"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Elements
        </button>
      </div>

      {/* Elements Tab */}
      {activeTab === "elements" && (
        <>
          <div className="overflow-hidden rounded-xl border border-border">
            <AdminSearchFilterBar
              searchQuery={searchTerm}
              onSearchChange={setSearchTerm}
              searchPlaceholder="Search element name..."
              filters={elFilterRows}
              countLabel={`${filteredElements.length} element${filteredElements.length !== 1 ? "s" : ""}`}
            />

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
                    paginatedElements.map((element) => {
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
                              Graphics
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
            <AdminPagination
              currentPage={elPage}
              totalPages={elTotalPages}
              totalItems={filteredElements.length}
              onPageChange={setElPage}
              itemsPerPage={ITEMS_PER_PAGE}
              noun="elements"
              variant="compact"
            />
          </div>
        </>
      )}

      {/* Ready-Made Tab */}
      {activeTab === "ready-made" && (
        <>
          <div className="overflow-hidden rounded-xl border border-border">
            <AdminSearchFilterBar
              searchQuery={rmSearchTerm}
              onSearchChange={setRmSearchTerm}
              searchPlaceholder="Search ready-made name..."
              filters={rmFilterRows}
              countLabel={`${filteredReadyMade.length} template${filteredReadyMade.length !== 1 ? "s" : ""}`}
            />

            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px]">
                <thead className="border-b border-border bg-muted/30">
                  <tr>
                    <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                      Template
                    </th>
                    <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                      Fields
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
                  {isLoadingReadyMade ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-sm text-muted-foreground">
                        Loading ready-made templates...
                      </td>
                    </tr>
                  ) : filteredReadyMade.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-sm text-muted-foreground">
                        No ready-made templates found. Click &quot;Create Ready-Made&quot; to add one.
                      </td>
                    </tr>
                  ) : (
                    paginatedReadyMade.map((tpl) => {
                      const thumbSrc = tpl.thumbnail_url || tpl.preview_url;
                      const payload = tpl.design_payload as { editable_fields?: unknown[] } | null;
                      const fieldCount = Array.isArray(payload?.editable_fields) ? payload.editable_fields.length : 0;

                      return (
                        <tr key={tpl.id} className="hover:bg-muted/20">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-md border border-border bg-muted/30">
                                {thumbSrc ? (
                                  <img
                                    src={thumbSrc}
                                    alt={tpl.name}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <ImageIcon className="h-5 w-5 text-muted-foreground" />
                                )}
                              </div>
                              <div>
                                <p className="text-sm font-semibold text-foreground">
                                  {tpl.name}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-sm text-muted-foreground">
                            {fieldCount} field{fieldCount !== 1 ? "s" : ""}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={[
                                "rounded-full px-2 py-1 text-xs font-semibold",
                                tpl.is_active
                                  ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300"
                                  : "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
                              ].join(" ")}
                            >
                              {tpl.is_active ? "Active" : "Inactive"}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-sm text-muted-foreground">
                            {new Date(tpl.updated_at).toLocaleString()}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void handleToggleReadyMade(tpl)}
                                className="inline-flex items-center gap-1 rounded-md border border-input px-2 py-1 text-xs transition hover:bg-muted"
                              >
                                {tpl.is_active ? (
                                  <ToggleRight className="h-3.5 w-3.5 text-green-600" />
                                ) : (
                                  <ToggleLeft className="h-3.5 w-3.5 text-amber-600" />
                                )}
                                {tpl.is_active ? "Deactivate" : "Activate"}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteReadyMade(tpl)}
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
            <AdminPagination
              currentPage={rmPage}
              totalPages={rmTotalPages}
              totalItems={filteredReadyMade.length}
              onPageChange={setRmPage}
              itemsPerPage={ITEMS_PER_PAGE}
              noun="templates"
              variant="compact"
            />
          </div>
        </>
      )}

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
