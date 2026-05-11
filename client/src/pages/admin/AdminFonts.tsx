import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Plus,
  RefreshCw,
  ToggleLeft,
  ToggleRight,
  Trash2,
  Upload,
  Type,
  AlertCircle,
  Loader2,
} from "lucide-react";
import AdminSearchFilterBar from "../../components/admin/AdminSearchFilterBar";
import type { FilterRow } from "../../components/admin/AdminSearchFilterBar";
import AdminPagination from "../../components/admin/AdminPagination";
import { apiService } from "../../services/api";
import type {
  SystemFontCategory,
  SystemFontResponse,
} from "../../services/api";

const CATEGORY_LABELS: Record<SystemFontCategory, string> = {
  script: "Script / Cursive",
  serif: "Serif / Classic",
  sans: "Sans-Serif / Modern",
  handwritten: "Handwritten",
  display: "Display / Decorative",
};

const ACCEPTED_FONT_EXTENSIONS = [".ttf", ".otf", ".woff", ".woff2"];
const ITEMS_PER_PAGE = 20;

function fileToBase64DataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("Failed to read font file"));
    reader.readAsDataURL(file);
  });
}

function deriveFontNameFromFile(fileName: string): string {
  const withoutExt = fileName.replace(/\.(ttf|otf|woff2?|TTF|OTF|WOFF2?)$/, "");
  return withoutExt
    .replace(/[-_]+/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();
}

export function AdminFonts() {
  const [fonts, setFonts] = useState<SystemFontResponse[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"all" | SystemFontCategory>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [page, setPage] = useState(1);

  // Upload state
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [uploadFiles, setUploadFiles] = useState<File[]>([]);
  const [uploadCategory, setUploadCategory] = useState<SystemFontCategory>("script");
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string>("");
  const [uploadError, setUploadError] = useState<string>("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Bulk upload state
  const [bulkFiles, setBulkFiles] = useState<
    Array<{ file: File; name: string; category: SystemFontCategory; status: "pending" | "uploading" | "done" | "error"; error?: string }>
  >([]);

  const fetchFonts = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await apiService.systemFonts.list({
        include_inactive: 1,
      });
      setFonts(response);
    } catch (error) {
      console.error("Failed to load system fonts:", error);
      setFonts([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchFonts();
  }, [fetchFonts]);

  const filteredFonts = useMemo(() => {
    return fonts.filter((font) => {
      const normalizedName = font.name.toLowerCase();
      const query = searchTerm.trim().toLowerCase();
      const matchesQuery = query.length === 0 || normalizedName.includes(query);
      const matchesCategory =
        categoryFilter === "all" || font.category === categoryFilter;
      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "active" ? font.is_active : !font.is_active);
      return matchesQuery && matchesCategory && matchesStatus;
    });
  }, [categoryFilter, fonts, searchTerm, statusFilter]);

  // Reset page when filters change
  useEffect(() => { setPage(1); }, [searchTerm, categoryFilter, statusFilter]);

  // Paginated slice
  const totalPages = Math.max(1, Math.ceil(filteredFonts.length / ITEMS_PER_PAGE));
  const paginatedFonts = useMemo(() => {
    const start = (page - 1) * ITEMS_PER_PAGE;
    return filteredFonts.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredFonts, page]);

  // Filter row configs
  const filterRows: FilterRow[] = useMemo(() => [
    {
      key: "category",
      label: "Category",
      options: [
        { value: "all", label: "All" },
        ...Object.entries(CATEGORY_LABELS).map(([value, label]) => ({ value, label })),
      ],
      value: categoryFilter,
      onChange: (v: string) => setCategoryFilter(v as "all" | SystemFontCategory),
      resetValue: "all",
    },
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
  ], [categoryFilter, statusFilter]);

  const handleToggleStatus = async (font: SystemFontResponse) => {
    try {
      const updated = await apiService.systemFonts.update(font.id, {
        is_active: !font.is_active,
      });
      setFonts((prev) =>
        prev.map((entry) => (entry.id === font.id ? updated : entry)),
      );
    } catch (error) {
      console.error("Failed to update font status:", error);
    }
  };

  const handleDeleteFont = async (font: SystemFontResponse) => {
    const confirmed = window.confirm(
      `Delete "${font.name}"? This cannot be undone.`,
    );
    if (!confirmed) return;

    try {
      await apiService.systemFonts.delete(font.id);
      setFonts((prev) => prev.filter((entry) => entry.id !== font.id));
    } catch (error) {
      console.error("Failed to delete font:", error);
    }
  };

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    const validFiles = files.filter((file) => {
      const ext = "." + file.name.split(".").pop()?.toLowerCase();
      return ACCEPTED_FONT_EXTENSIONS.includes(ext);
    });

    if (validFiles.length === 0) {
      setUploadError("Please select valid font files (.ttf, .otf, .woff, .woff2)");
      return;
    }

    setUploadError("");

    if (validFiles.length === 1) {
      setUploadFiles(validFiles);
    } else {
      // Bulk mode
      const entries = validFiles.map((file) => ({
        file,
        name: deriveFontNameFromFile(file.name),
        category: uploadCategory,
        status: "pending" as const,
      }));
      setBulkFiles(entries);
      setUploadFiles([]);
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleSingleUpload = async () => {
    if (uploadFiles.length === 0) return;
    setIsUploading(true);
    setUploadError("");
    setUploadProgress("Reading font file...");

    try {
      const file = uploadFiles[0];
      const fontData = await fileToBase64DataUrl(file);
      const fontName = deriveFontNameFromFile(file.name);

      setUploadProgress(`Uploading "${fontName}"...`);

      await apiService.systemFonts.create({
        name: fontName,
        font_data: fontData,
        category: uploadCategory,
        is_active: true,
      });

      setUploadFiles([]);
      setUploadProgress("");
      setIsUploadModalOpen(false);
      void fetchFonts();
    } catch (error: unknown) {
      const msg =
        error instanceof Error ? error.message : "Upload failed";
      const axiosError = error as { response?: { data?: Record<string, unknown> } };
      if (axiosError?.response?.data) {
        const data = axiosError.response.data;
        const detail =
          typeof data.name === "object" && Array.isArray(data.name)
            ? (data.name as string[]).join(", ")
            : typeof data.detail === "string"
              ? data.detail
              : msg;
        setUploadError(detail);
      } else {
        setUploadError(msg);
      }
    } finally {
      setIsUploading(false);
      setUploadProgress("");
    }
  };

  const handleBulkUpload = async () => {
    setIsUploading(true);
    setUploadError("");

    for (let i = 0; i < bulkFiles.length; i++) {
      const entry = bulkFiles[i];
      if (entry.status === "done") continue;

      setBulkFiles((prev) =>
        prev.map((item, idx) =>
          idx === i ? { ...item, status: "uploading" } : item,
        ),
      );

      try {
        const fontData = await fileToBase64DataUrl(entry.file);
        await apiService.systemFonts.create({
          name: entry.name,
          font_data: fontData,
          category: entry.category,
          is_active: true,
        });

        setBulkFiles((prev) =>
          prev.map((item, idx) =>
            idx === i ? { ...item, status: "done" } : item,
          ),
        );
      } catch (error: unknown) {
        const axiosError = error as { response?: { data?: Record<string, unknown> } };
        let errorMsg = "Upload failed";
        if (axiosError?.response?.data) {
          const data = axiosError.response.data;
          errorMsg =
            typeof data.name === "object" && Array.isArray(data.name)
              ? (data.name as string[]).join(", ")
              : typeof data.detail === "string"
                ? data.detail
                : errorMsg;
        }

        setBulkFiles((prev) =>
          prev.map((item, idx) =>
            idx === i ? { ...item, status: "error", error: errorMsg } : item,
          ),
        );
      }
    }

    setIsUploading(false);
    void fetchFonts();
  };

  const closeBulkAndReset = () => {
    setBulkFiles([]);
    setUploadFiles([]);
    setUploadError("");
    setUploadProgress("");
    setIsUploadModalOpen(false);
  };

  const isBulkMode = bulkFiles.length > 0;
  const bulkDoneCount = bulkFiles.filter((f) => f.status === "done").length;
  const bulkErrorCount = bulkFiles.filter((f) => f.status === "error").length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">System Fonts</h1>
          <p className="text-muted-foreground">
            Manage fonts available in the Design Your Own editor. Upload .ttf, .otf, .woff, or .woff2 files.
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {fonts.length} font{fonts.length !== 1 ? "s" : ""} total
            {filteredFonts.length !== fonts.length && ` (${filteredFonts.length} shown)`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void fetchFonts()}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-input px-4 py-2 text-sm font-medium text-foreground transition hover:bg-muted"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => {
              setUploadFiles([]);
              setBulkFiles([]);
              setUploadError("");
              setUploadProgress("");
              setIsUploadModalOpen(true);
            }}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-zinc-800 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-100"
          >
            <Plus className="h-4 w-4" />
            Upload Fonts
          </button>
        </div>
      </div>

      {/* Font Table */}
      <div className="overflow-hidden rounded-xl border border-border">
        <AdminSearchFilterBar
          searchQuery={searchTerm}
          onSearchChange={setSearchTerm}
          searchPlaceholder="Search font name..."
          filters={filterRows}
          countLabel={`${filteredFonts.length} font${filteredFonts.length !== 1 ? "s" : ""}`}
        />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px]">
            <thead className="border-b border-border bg-muted/30">
              <tr>
                <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                  Font
                </th>
                <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                  Category
                </th>
                <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                  Status
                </th>
                <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                  Uploaded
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
                    Loading fonts...
                  </td>
                </tr>
              ) : filteredFonts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-muted-foreground">
                    {fonts.length === 0
                      ? "No fonts uploaded yet. Click \"Upload Fonts\" to get started."
                      : "No fonts match your filters."}
                  </td>
                </tr>
              ) : (
                paginatedFonts.map((font) => (
                  <tr key={font.id} className="hover:bg-muted/20">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-md border border-border bg-muted/30">
                          <Type className="h-5 w-5 text-muted-foreground" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-foreground">
                            {font.name}
                          </p>
                          {font.uploaded_by_username && (
                            <p className="text-xs text-muted-foreground">
                              by {font.uploaded_by_username}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-zinc-100 px-2 py-1 text-xs font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                        {CATEGORY_LABELS[font.category] || font.category}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={[
                          "rounded-full px-2 py-1 text-xs font-semibold",
                          font.is_active
                            ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300"
                            : "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
                        ].join(" ")}
                      >
                        {font.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm text-muted-foreground">
                      {new Date(font.created_at).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleToggleStatus(font)}
                          className="inline-flex items-center gap-1 rounded-md border border-input px-2 py-1 text-xs transition hover:bg-muted"
                        >
                          {font.is_active ? (
                            <ToggleRight className="h-3.5 w-3.5 text-green-600" />
                          ) : (
                            <ToggleLeft className="h-3.5 w-3.5 text-amber-600" />
                          )}
                          {font.is_active ? "Deactivate" : "Activate"}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteFont(font)}
                          className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2 py-1 text-xs text-red-700 transition hover:bg-red-50 dark:border-red-900/40 dark:text-red-300 dark:hover:bg-red-900/20"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <AdminPagination
          currentPage={page}
          totalPages={totalPages}
          totalItems={filteredFonts.length}
          onPageChange={setPage}
          itemsPerPage={ITEMS_PER_PAGE}
          noun="fonts"
          variant="compact"
        />
      </div>

      {/* Upload Modal */}
      {isUploadModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-xl border border-border bg-background p-6 shadow-xl">
            <h2 className="mb-4 text-lg font-bold text-foreground">
              {isBulkMode ? "Bulk Upload Fonts" : "Upload Font"}
            </h2>

            {!isBulkMode && (
              <>
                {/* File picker */}
                <div className="mb-4">
                  <label className="mb-1 block text-sm font-medium text-foreground">
                    Font File(s)
                  </label>
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border px-4 py-8 text-sm text-muted-foreground transition hover:border-primary hover:text-foreground"
                  >
                    <Upload className="h-5 w-5" />
                    {uploadFiles.length > 0
                      ? uploadFiles[0].name
                      : "Click to select font files (.ttf, .otf, .woff, .woff2)"}
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".ttf,.otf,.woff,.woff2"
                    multiple
                    onChange={handleFileSelect}
                    className="hidden"
                  />
                </div>

                {/* Category */}
                <div className="mb-4">
                  <label className="mb-1 block text-sm font-medium text-foreground">
                    Category
                  </label>
                  <select
                    value={uploadCategory}
                    onChange={(event) =>
                      setUploadCategory(event.target.value as SystemFontCategory)
                    }
                    className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none transition focus:border-primary focus:ring-1 focus:ring-primary"
                  >
                    {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            {/* Bulk file list */}
            {isBulkMode && (
              <div className="mb-4">
                <p className="mb-2 text-sm text-muted-foreground">
                  {bulkFiles.length} files selected — {bulkDoneCount} uploaded
                  {bulkErrorCount > 0 && `, ${bulkErrorCount} failed`}
                </p>
                <div className="max-h-64 overflow-y-auto rounded-lg border border-border">
                  {bulkFiles.map((entry, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-2 border-b border-border px-3 py-2 last:border-b-0"
                    >
                      <div className="min-w-0 flex-1">
                        <input
                          type="text"
                          value={entry.name}
                          disabled={entry.status === "done" || entry.status === "uploading"}
                          onChange={(event) => {
                            const newName = event.target.value;
                            setBulkFiles((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, name: newName } : item,
                              ),
                            );
                          }}
                          className="w-full rounded border border-input bg-background px-2 py-1 text-xs outline-none focus:border-primary disabled:opacity-50"
                        />
                        {entry.error && (
                          <p className="mt-0.5 text-xs text-red-500">{entry.error}</p>
                        )}
                      </div>
                      <select
                        value={entry.category}
                        disabled={entry.status === "done" || entry.status === "uploading"}
                        onChange={(event) => {
                          const newCat = event.target.value as SystemFontCategory;
                          setBulkFiles((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, category: newCat } : item,
                            ),
                          );
                        }}
                        className="rounded border border-input bg-background px-1 py-1 text-xs outline-none disabled:opacity-50"
                      >
                        {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                      <div className="w-16 text-right">
                        {entry.status === "pending" && (
                          <span className="text-xs text-muted-foreground">Pending</span>
                        )}
                        {entry.status === "uploading" && (
                          <Loader2 className="ml-auto h-4 w-4 animate-spin text-primary" />
                        )}
                        {entry.status === "done" && (
                          <span className="text-xs font-semibold text-green-600">Done</span>
                        )}
                        {entry.status === "error" && (
                          <span className="text-xs font-semibold text-red-500">Failed</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Error */}
            {uploadError && (
              <div className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 dark:border-red-900/40 dark:bg-red-900/20">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <p className="text-sm text-red-700 dark:text-red-300">{uploadError}</p>
              </div>
            )}

            {/* Progress */}
            {uploadProgress && (
              <div className="mb-4 flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                {uploadProgress}
              </div>
            )}

            {/* Actions */}
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={closeBulkAndReset}
                disabled={isUploading}
                className="rounded-lg border border-input px-4 py-2 text-sm font-medium text-foreground transition hover:bg-muted disabled:opacity-50"
              >
                {isBulkMode && bulkDoneCount > 0 ? "Close" : "Cancel"}
              </button>
              {!isBulkMode && uploadFiles.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleSingleUpload()}
                  disabled={isUploading}
                  className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-50 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-100"
                >
                  {isUploading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4" />
                  )}
                  Upload
                </button>
              )}
              {isBulkMode && bulkDoneCount < bulkFiles.length && (
                <button
                  type="button"
                  onClick={() => void handleBulkUpload()}
                  disabled={isUploading}
                  className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-50 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-100"
                >
                  {isUploading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4" />
                  )}
                  Upload All ({bulkFiles.length - bulkDoneCount} remaining)
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminFonts;
