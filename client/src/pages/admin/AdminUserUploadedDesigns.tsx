import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, Download, Trash2, Eye, X } from "lucide-react";
import AdminSearchFilterBar from "../../components/admin/AdminSearchFilterBar";
import AdminPagination from "../../components/admin/AdminPagination";
import { apiService } from "../../services/api";

const ITEMS_PER_PAGE = 20;

interface UploadedFontItem {
  name: string;
  source: string;
}

interface UploadedImageItem {
  id: string;
  name: string;
  source: string;
}

interface UserWithFonts {
  id: string;
  email: string;
  name: string;
  uploadedFonts: UploadedFontItem[];
  uploadedImages: UploadedImageItem[];
}

export function AdminUserUploadedDesigns() {
  const [usersWithFonts, setUsersWithFonts] = useState<UserWithFonts[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [previewFont, setPreviewFont] = useState<UploadedFontItem | null>(null);
  const [previewImage, setPreviewImage] = useState<UploadedImageItem | null>(null);
  const [activeTab, setActiveTab] = useState<"fonts" | "images">("fonts");
  const [page, setPage] = useState(1);

  // Load font dynamically when preview modal opens
  useEffect(() => {
    if (!previewFont) return;

    const loadFont = async () => {
      try {
        const fontFace = new FontFace(previewFont.name, `url(${previewFont.source})`);
        await fontFace.load();
        document.fonts.add(fontFace);
      } catch (error) {
        console.error(`Failed to load font ${previewFont.name}:`, error);
      }
    };

    loadFont();
  }, [previewFont]);

  const fetchUserUploadedDesigns = useCallback(async () => {
    setIsLoading(true);
    try {
      const allUsers = await apiService.admin.users.getAll();
      
      const usersWithFontsData: UserWithFonts[] = [];
      
      for (const user of allUsers) {
        const uploadedFonts = (user as { uploaded_fonts?: unknown }).uploaded_fonts;
        const uploadedImages = (user as { uploaded_images?: unknown }).uploaded_images;

        const fonts = Array.isArray(uploadedFonts) ? (uploadedFonts as UploadedFontItem[]) : [];
        const images = Array.isArray(uploadedImages) ? (uploadedImages as UploadedImageItem[]) : [];

        if (fonts.length > 0 || images.length > 0) {
          usersWithFontsData.push({
            id: user.id,
            email: user.email || "",
            name: user.name || user.email || "Unknown",
            uploadedFonts: fonts,
            uploadedImages: images,
          });
        }
      }
      
      setUsersWithFonts(usersWithFontsData);
    } catch (error) {
      console.error("Failed to load user uploaded designs:", error);
      setUsersWithFonts([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchUserUploadedDesigns();
  }, [fetchUserUploadedDesigns]);

  const filteredUsers = useMemo(() => usersWithFonts.filter((user) => {
    const hasContent =
      activeTab === "fonts"
        ? user.uploadedFonts.length > 0
        : user.uploadedImages.length > 0;
    if (!hasContent) return false;
    const query = searchTerm.trim().toLowerCase();
    if (!query) return true;
    return (
      user.name.toLowerCase().includes(query) ||
      user.email.toLowerCase().includes(query)
    );
  }), [usersWithFonts, activeTab, searchTerm]);

  // Reset page when filters change
  useEffect(() => { setPage(1); }, [searchTerm, activeTab]);

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / ITEMS_PER_PAGE));
  const paginatedUsers = useMemo(() => {
    const start = (page - 1) * ITEMS_PER_PAGE;
    return filteredUsers.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredUsers, page]);

  const handleDownloadImage = (image: UploadedImageItem, userName: string) => {
    try {
      const link = document.createElement("a");
      link.href = image.source;
      link.download = `${userName}_${image.name}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (error) {
      console.error("Failed to download image:", error);
    }
  };

  const handleDeleteImage = async (userId: string, imageId: string) => {
    const confirmed = window.confirm(
      `Delete this image from the user? This cannot be undone.`,
    );
    if (!confirmed) return;

    try {
      const user = usersWithFonts.find((u) => u.id === userId);
      if (!user) return;

      const updatedImages = user.uploadedImages.filter((img) => img.id !== imageId);

      await apiService.admin.users.update(userId, {
        uploaded_images: updatedImages,
      });

      setUsersWithFonts((prev) =>
        prev.map((u) =>
          u.id === userId ? { ...u, uploadedImages: updatedImages } : u,
        ),
      );
    } catch (error) {
      console.error("Failed to delete image:", error);
    }
  };

  const handleDownloadFont = (font: UploadedFontItem, userName: string) => {
    try {
      const link = document.createElement("a");
      link.href = font.source;
      link.download = `${userName}_${font.name}.ttf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (error) {
      console.error("Failed to download font:", error);
    }
  };

  const handleDeleteFont = async (userId: string, fontName: string) => {
    const confirmed = window.confirm(
      `Delete font "${fontName}" from this user? This cannot be undone.`,
    );
    if (!confirmed) return;

    try {
      const user = usersWithFonts.find((u) => u.id === userId);
      if (!user) return;

      const updatedFonts = user.uploadedFonts.filter(
        (font) => font.name !== fontName,
      );

      await apiService.admin.users.update(userId, {
        uploaded_fonts: updatedFonts,
      });

      setUsersWithFonts((prev) =>
        prev.map((u) =>
          u.id === userId
            ? { ...u, uploadedFonts: updatedFonts }
            : u,
        ),
      );
    } catch (error) {
      console.error("Failed to delete font:", error);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Customer Uploads</h1>
          <p className="text-muted-foreground">
            View and manage fonts and images uploaded by customers.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void fetchUserUploadedDesigns()}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-input px-4 py-2 text-sm font-medium text-foreground transition hover:bg-muted"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
        </div>
      </div>

      <div className="flex gap-2 border-b border-border">
        <button
          type="button"
          onClick={() => setActiveTab("fonts")}
          className={`px-4 py-2 text-sm font-medium transition-colors ${
            activeTab === "fonts"
              ? "border-b-2 border-primary text-foreground"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Uploaded Fonts
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("images")}
          className={`px-4 py-2 text-sm font-medium transition-colors ${
            activeTab === "images"
              ? "border-b-2 border-primary text-foreground"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Uploaded Images
        </button>
      </div>

      <div className="overflow-hidden rounded-xl border border-border">
        <AdminSearchFilterBar
          searchQuery={searchTerm}
          onSearchChange={setSearchTerm}
          searchPlaceholder="Search by user name or email..."
          filters={[]}
          countLabel={`${filteredUsers.length} user${filteredUsers.length !== 1 ? "s" : ""}`}
        />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px]">
            <thead className="border-b border-border bg-muted/30">
              <tr>
                <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                  User
                </th>
                <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                  Email
                </th>
                <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                  {activeTab === "fonts" ? "Uploaded Fonts" : "Uploaded Images"}
                </th>
                <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                  Total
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
                    Loading customer uploads...
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-muted-foreground">
                    {searchTerm ? "No customers found matching your search." : `No customer uploaded ${activeTab} found.`}
                  </td>
                </tr>
              ) : (
                paginatedUsers.map((user) => (
                  <tr key={user.id} className="hover:bg-muted/20">
                    <td className="px-4 py-3">
                      <p className="text-sm font-semibold text-foreground">
                        {user.name}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-sm text-muted-foreground">
                        {user.email}
                      </p>
                    </td>
                    {activeTab === "fonts" ? (
                      <>
                        <td className="px-4 py-3">
                          <div className="space-y-1">
                            {user.uploadedFonts.map((font) => (
                              <div
                                key={font.name}
                                className="rounded-full bg-zinc-100 px-2 py-1 text-xs font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                              >
                                {font.name}
                              </div>
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-full bg-primary/10 px-2 py-1 text-xs font-semibold text-primary">
                            {user.uploadedFonts.length}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="space-y-1">
                            {user.uploadedFonts.map((font) => (
                              <div key={font.name} className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setPreviewFont(font)}
                                  className="p-2 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-all duration-200 hover:scale-105 group"
                                  title={`View ${font.name}`}
                                >
                                  <Eye className="w-4 h-4 text-blue-600 group-hover:text-blue-700" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDownloadFont(font, user.name)}
                                  className="p-2 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 rounded-lg transition-all duration-200 hover:scale-105 group"
                                  title={`Download ${font.name}`}
                                >
                                  <Download className="w-4 h-4 text-emerald-600 group-hover:text-emerald-700" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteFont(user.id, font.name)}
                                  className="p-2 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-all duration-200 hover:scale-105 group"
                                  title={`Delete ${font.name}`}
                                >
                                  <Trash2 className="w-4 h-4 text-red-500 group-hover:text-red-600" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-2">
                            {user.uploadedImages.map((image) => (
                              <img
                                key={image.id}
                                src={image.source}
                                alt={image.name}
                                className="h-12 w-12 cursor-pointer rounded-md object-cover border border-border"
                                onClick={() => setPreviewImage(image)}
                                title={image.name}
                              />
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-full bg-primary/10 px-2 py-1 text-xs font-semibold text-primary">
                            {user.uploadedImages.length}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="space-y-1">
                            {user.uploadedImages.map((image) => (
                              <div key={image.id} className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setPreviewImage(image)}
                                  className="p-2 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-all duration-200 hover:scale-105 group"
                                  title={`View ${image.name}`}
                                >
                                  <Eye className="w-4 h-4 text-blue-600 group-hover:text-blue-700" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDownloadImage(image, user.name)}
                                  className="p-2 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 rounded-lg transition-all duration-200 hover:scale-105 group"
                                  title={`Download ${image.name}`}
                                >
                                  <Download className="w-4 h-4 text-emerald-600 group-hover:text-emerald-700" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteImage(user.id, image.id)}
                                  className="p-2 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-all duration-200 hover:scale-105 group"
                                  title={`Delete ${image.name}`}
                                >
                                  <Trash2 className="w-4 h-4 text-red-500 group-hover:text-red-600" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </td>
                      </>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <AdminPagination
          currentPage={page}
          totalPages={totalPages}
          totalItems={filteredUsers.length}
          onPageChange={setPage}
          itemsPerPage={ITEMS_PER_PAGE}
          noun="users"
          variant="compact"
        />
      </div>

      {/* Image Preview Modal */}
      {previewImage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="relative w-full max-w-2xl rounded-lg bg-background p-6 shadow-lg">
            <button
              type="button"
              onClick={() => setPreviewImage(null)}
              className="absolute right-4 top-4 rounded-md p-1 hover:bg-muted"
              title="Close"
            >
              <X className="h-5 w-5" />
            </button>
            <h3 className="mb-4 text-lg font-semibold">Image Preview</h3>
            <p className="mb-2 text-sm text-muted-foreground">Image Name: {previewImage.name}</p>
            <div className="flex items-center justify-center rounded-lg border border-border bg-muted/30 p-4">
              <img
                src={previewImage.source}
                alt={previewImage.name}
                className="max-h-[60vh] max-w-full object-contain"
              />
            </div>
          </div>
        </div>
      )}

      {/* Font Preview Modal */}
      {previewFont && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="relative w-full max-w-lg rounded-lg bg-background p-6 shadow-lg">
            <button
              type="button"
              onClick={() => setPreviewFont(null)}
              className="absolute right-4 top-4 rounded-md p-1 hover:bg-muted"
              title="Close"
            >
              <X className="h-5 w-5" />
            </button>
            <h3 className="mb-4 text-lg font-semibold">Font Preview</h3>
            <p className="mb-2 text-sm text-muted-foreground">Font Name: {previewFont.name}</p>
            <div
              className="mb-4 rounded-lg border border-border bg-muted/30 p-4"
              style={{ fontFamily: previewFont.name, fontSize: '24px' }}
            >
              The quick brown fox jumps over the lazy dog.
            </div>
            <div
              className="mb-4 rounded-lg border border-border bg-muted/30 p-4"
              style={{ fontFamily: previewFont.name, fontSize: '16px' }}
            >
              ABCDEFGHIJKLMNOPQRSTUVWXYZ
              <br />
              abcdefghijklmnopqrstuvwxyz
              <br />
              0123456789
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminUserUploadedDesigns;
