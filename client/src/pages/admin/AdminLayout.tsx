import { useState, useEffect, useMemo } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Search, Bell, Moon, Sun } from "lucide-react";
import { AdminSidebar } from "../../components/admin/AdminSidebar";
import { AdminDashboard } from "./AdminDashboard";
import { AdminProducts } from "./AdminProducts";
import { AdminUsers } from "./AdminUsers";
import AdminWarehouses from "./AdminWarehouses";
import AdminTestimonials from "./AdminTestimonials";
import AdminReviews from "./AdminReviews";
import AdminSettings from "./AdminSettings";
import AdminDesigns from "./AdminDesigns";
import AdminOrders from "./AdminOrders";
import AdminSystemActivities from "./AdminSystemActivities";
import AddProductForm from "./AddProductForm";
import AddVariantForm from "./AddVariantForm.tsx";
import AdminRecentlyDeletedProducts from "./AdminRecentlyDeletedProducts";
import AllCategoriesPage from "./AllCategoriesPage";
import { apiService } from "../../services/api";
import api from "../../services/api";
import type { AdminOrderResponse, ReviewResponse } from "../../services/api";
import { mockNotifications } from "../../data/mockAdminData";
import type {
  DashboardStats,
  Product,
  ProductFormData,
  User,
  UserFormData,
  Testimonial,
  Review,
  Design,
  DesignFormData,
  RecentlyDeletedProductEntry,
} from "../../types/admin";

const RECENTLY_DELETED_PRODUCTS_STORAGE_KEY =
  "admin_recently_deleted_products_v1";
const RECENTLY_DELETED_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

const readRecentlyDeletedProducts = (): RecentlyDeletedProductEntry[] => {
  if (typeof window === "undefined") {
    return [];
  }

  try {
    const stored = window.localStorage.getItem(
      RECENTLY_DELETED_PRODUCTS_STORAGE_KEY,
    );
    if (!stored) {
      return [];
    }

    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.filter((entry): entry is RecentlyDeletedProductEntry => {
      if (!entry || typeof entry !== "object") {
        return false;
      }

      const typedEntry = entry as Record<string, unknown>;
      const product = typedEntry.product;

      return (
        product !== null &&
        typeof product === "object" &&
        typeof (product as { id?: unknown }).id === "string" &&
        typeof typedEntry.deletedAt === "string" &&
        typeof typedEntry.purgeAt === "string"
      );
    });
  } catch (error) {
    console.error("Failed to read recently deleted products from storage:", error);
    return [];
  }
};

export function AdminLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const [activeSection, setActiveSection] = useState("dashboard");
  const [products, setProducts] = useState<Product[]>([]);
  const [recentlyDeletedProducts, setRecentlyDeletedProducts] = useState<
    RecentlyDeletedProductEntry[]
  >(readRecentlyDeletedProducts);
  const [recentlyDeletedPurgeTick, setRecentlyDeletedPurgeTick] = useState(0);
  const [users, setUsers] = useState<User[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [orders, setOrders] = useState<AdminOrderResponse[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [designs, setDesigns] = useState<Design[]>([]);
  const [dashboardStats, setDashboardStats] = useState<DashboardStats>({
    totalProducts: 0,
    totalSales: 0,
    revenue: 0,
    activeUsers: 0,
    salesGrowth: 0,
    revenueGrowth: 0,
    productsGrowth: 0,
    usersGrowth: 0,
  });
  const [loading, setLoading] = useState(true);
  const [showNotifications, setShowNotifications] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(() => {
    const stored = localStorage.getItem("theme");
    if (stored) {
      return stored === "dark";
    }
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  });

  const mapReviewToAdminReview = (review: ReviewResponse): Review => ({
    id: review.id.toString(),
    userId: review.user,
    userName: review.user_display_name,
    productId: review.product,
    productName: review.product_name,
    orderItemId: review.order_item,
    orderNumber: review.order_number,
    rating: review.rating as 1 | 2 | 3 | 4 | 5,
    title: review.title,
    comment: review.comment,
    imageUrl: review.image_url,
    imageUrls: Array.isArray(review.image_urls) ? review.image_urls : [],
    isApproved: review.is_approved,
    showOnLanding: Boolean(review.show_on_landing),
    createdAt: review.created_at,
    updatedAt: review.updated_at,
  });

  const testimonials = useMemo<Testimonial[]>(
    () =>
      reviews.map((review) => ({
        id: review.id,
        customerName: review.userName,
        customerEmail: `User #${review.userId}`,
        customerAvatar: undefined,
        rating: review.rating,
        title: review.title || "Customer Review",
        comment: review.comment,
        productId: review.productId ? String(review.productId) : undefined,
        productName: review.productName,
        isApproved: review.isApproved,
        showOnLandingPage: Boolean(review.showOnLanding),
        createdAt: review.createdAt,
        updatedAt: review.updatedAt,
        status: review.isApproved ? "approved" : "pending",
      })),
    [reviews],
  );

  const recentlyDeletedProductIds = useMemo(
    () => new Set(recentlyDeletedProducts.map((entry) => entry.product.id)),
    [recentlyDeletedProducts],
  );

  const visibleProducts = useMemo(
    () =>
      products.filter((product) => !recentlyDeletedProductIds.has(product.id)),
    [products, recentlyDeletedProductIds],
  );

  // Sync URL with activeSection
  useEffect(() => {
    const pathSegment = location.pathname.split("/")[2] || "dashboard";
    if (pathSegment === "add-product") {
      setActiveSection("add-product");
    } else if (pathSegment === "add-variant") {
      setActiveSection("add-variant");
    } else if (pathSegment === "recently-deleted") {
      setActiveSection("recently-deleted");
    } else if (pathSegment === "activities") {
      setActiveSection("activities");
    } else if (pathSegment === "products") {
      setActiveSection("products");
    } else if (pathSegment === "categories") {
      setActiveSection("categories");
    } else if (pathSegment === "users") {
      setActiveSection("users");
    } else if (pathSegment === "orders") {
      setActiveSection("orders");
    } else if (pathSegment === "warehouses") {
      setActiveSection("warehouses");
    } else if (pathSegment === "designs") {
      setActiveSection("designs");
    } else if (pathSegment === "testimonials") {
      setActiveSection("testimonials");
    } else if (pathSegment === "reviews") {
      setActiveSection("reviews");
    } else if (pathSegment === "settings") {
      setActiveSection("settings");
    } else {
      setActiveSection("dashboard");
    }
  }, [location.pathname]);

  // Navigate when activeSection changes
  const handleSectionChange = (section: string) => {
    setActiveSection(section);
    if (section === "dashboard") {
      navigate("/admin");
    } else {
      navigate(`/admin/${section}`);
    }
  };

  // Fetch initial data
  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        const [productsData, statsData] = await Promise.all([
          apiService.admin.getAllProducts(),
          apiService.admin.getDashboardStats(),
        ]);

        setProducts(productsData);
        setDashboardStats(statsData);
      } catch (error) {
        console.error("Error fetching admin data:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  // Fetch reviews
  const fetchReviews = async () => {
    try {
      setReviewsLoading(true);
      const reviewsData = await apiService.admin.reviews.getAll();
      const transformedReviews: Review[] = reviewsData.map(mapReviewToAdminReview);
      setReviews(transformedReviews);
    } catch (error) {
      console.error("Error fetching reviews:", error);
    } finally {
      setReviewsLoading(false);
    }
  };

  const fetchOrders = async () => {
    try {
      setOrdersLoading(true);
      const ordersData = await apiService.admin.orders.getAll();
      setOrders(ordersData);
    } catch (error) {
      console.error("Error fetching orders:", error);
    } finally {
      setOrdersLoading(false);
    }
  };

  const fetchUsers = async () => {
    try {
      setUsersLoading(true);
      setUsersError(null);
      const usersData = await apiService.admin.users.getAll();
      setUsers(usersData);
    } catch (error: unknown) {
      console.error("Error fetching users:", error);
      const status =
        error && typeof error === "object" && "response" in error
          ? (error as { response?: { status?: number } }).response?.status
          : undefined;

      if (status === 401 || status === 403) {
        setUsersError(
          "You are signed in, but this account does not have admin permissions to view users.",
        );
      } else {
        setUsersError("Failed to load users. Please try again.");
      }
      setUsers([]);
    } finally {
      setUsersLoading(false);
    }
  };

  const refreshDashboardStats = async () => {
    try {
      const statsData = await apiService.admin.getDashboardStats();
      setDashboardStats(statsData);
    } catch (error) {
      console.error("Error refreshing dashboard stats:", error);
    }
  };

  // Fetch reviews when navigating to reviews/testimonials section
  useEffect(() => {
    if (activeSection === "reviews" || activeSection === "testimonials") {
      void fetchReviews();
    }
  }, [activeSection]);

  useEffect(() => {
    if (activeSection === "orders") {
      fetchOrders();
    }
  }, [activeSection]);

  useEffect(() => {
    if (activeSection === "users") {
      void fetchUsers();
    }
  }, [activeSection]);

  useEffect(() => {
    if (activeSection === "dashboard") {
      void refreshDashboardStats();
    }
  }, [activeSection]);

  // Theme management
  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add("dark");
      localStorage.setItem("theme", "dark");
    } else {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("theme", "light");
    }
  }, [isDarkMode]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        RECENTLY_DELETED_PRODUCTS_STORAGE_KEY,
        JSON.stringify(recentlyDeletedProducts),
      );
    } catch (error) {
      console.error("Failed to persist recently deleted products:", error);
    }
  }, [recentlyDeletedProducts]);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setRecentlyDeletedPurgeTick((tick) => tick + 1);
    }, 60_000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    const now = Date.now();
    const expiredEntries = recentlyDeletedProducts.filter(
      (entry) => new Date(entry.purgeAt).getTime() <= now,
    );

    if (expiredEntries.length === 0) {
      return;
    }

    const expiredIds = new Set(expiredEntries.map((entry) => entry.product.id));
    setRecentlyDeletedProducts((prev) =>
      prev.filter((entry) => !expiredIds.has(entry.product.id)),
    );
    setProducts((prev) => prev.filter((product) => !expiredIds.has(product.id)));

    void (async () => {
      await Promise.all(
        expiredEntries.map(async (entry) => {
          try {
            await apiService.admin.deleteProduct(entry.product.id);
          } catch (error) {
            console.error(
              `Failed to auto-delete expired product ${entry.product.id}:`,
              error,
            );
          }
        }),
      );
    })();
  }, [recentlyDeletedProducts, recentlyDeletedPurgeTick]);

  // Refetch products when navigating to product management sections
  useEffect(() => {
    if (
      activeSection === "products" ||
      activeSection === "add-variant" ||
      activeSection === "recently-deleted"
    ) {
      const refetchProducts = async () => {
        try {
          const productsData = await apiService.admin.getAllProducts();
          setProducts(productsData);
        } catch (error) {
          console.error("Error refetching products:", error);
        }
      };
      refetchProducts();
    }
  }, [activeSection]);

  const handleThemeToggle = () => {
    setIsDarkMode(!isDarkMode);
  };

  // Product management handlers
  const handleAddProduct = async (productData: ProductFormData) => {
    try {
      const parsedCategoryId = Number(productData.category);
      const categoryId = Number.isFinite(parsedCategoryId) && parsedCategoryId > 0
        ? parsedCategoryId
        : undefined;
      const categorySlug = categoryId ? undefined : productData.category;

      if (!categoryId && !categorySlug) {
        console.error("Error adding product: category is required");
        return;
      }

      const newProduct = await apiService.admin.createProduct({
        name: productData.name,
        description: productData.description,
        category_id: categoryId,
        category_slug: categorySlug,
        base_price: productData.price,
        image_url: productData.image || "",
        is_active: productData.status === "active",
        minimum_quantity: productData.minimumQuantity,
        maximum_quantity: productData.maximumQuantity,
        allow_preorder: Boolean(productData.allowPreorder),
        preorder_message: productData.allowPreorder
          ? (productData.preorderMessage || "")
          : "",
      });
      setProducts((prev) => [...prev, newProduct]);
      // Navigate back to products after successful creation
      setTimeout(() => {
        navigate("/admin/products");
      }, 500);
    } catch (error) {
      console.error("Error adding product:", error);
      throw error;
    }
  };

  const handleUpdateProduct = async (
    productId: string,
    productData: ProductFormData,
  ) => {
    try {
      const parsedCategoryId = Number(productData.category);
      const categoryId = Number.isFinite(parsedCategoryId) && parsedCategoryId > 0
        ? parsedCategoryId
        : undefined;
      const categorySlug = categoryId ? undefined : productData.category;

      await apiService.admin.updateProduct(productId, {
        name: productData.name,
        description: productData.description,
        category_id: categoryId,
        category_slug: categorySlug,
        base_price: productData.price,
        image_url: productData.image || "",
        image_urls: productData.images || [],
        is_active: productData.status === "active",
        minimum_quantity: productData.minimumQuantity,
        maximum_quantity: productData.maximumQuantity,
        allow_preorder: Boolean(productData.allowPreorder),
        preorder_message: productData.allowPreorder
          ? (productData.preorderMessage || "")
          : "",
        variant_attributes: productData.variantAttributes,
        is_customizable: Boolean(productData.isCustomizable),
        customization_product_type: productData.customizationProductType || undefined,
        customization_display_name: productData.customizationDisplayName || "",
        customization_preview_image_url:
          productData.customizationPreviewImageUrl || "",
        customization_supports_3d: Boolean(productData.customizationSupports3d),
        customization_3d_model_url: productData.customizationSupports3d
          ? (productData.customization3dModelUrl || "")
          : "",
      });

      const desiredStock = Number(productData.stock);
      if (Number.isFinite(desiredStock) && desiredStock >= 0) {
        try {
          const variantsResponse = await api.get("/variants/", {
            params: { product: productId },
          });

          const rawVariantData = variantsResponse.data;
          const variants = Array.isArray(rawVariantData)
            ? rawVariantData
            : Array.isArray(rawVariantData?.results)
              ? rawVariantData.results
              : [];

          if (variants.length === 1) {
            await api.patch(`/variants/${variants[0].id}/`, {
              stock_quantity: desiredStock,
              is_available: desiredStock > 0,
            });
          } else if (variants.length === 0 && desiredStock > 0) {
            await api.post("/variants/", {
              product: Number(productId),
              attributes: {},
              stock_quantity: desiredStock,
              price_adjustment: 0,
              is_available: desiredStock > 0,
            });
          }
        } catch (stockSyncError) {
          // Keep product update successful even if stock sync fails.
          console.warn("Stock sync failed after product update:", stockSyncError);
        }
      }

      // Refetch to keep total stock and category display in sync with backend.
      const refreshedProducts = await apiService.admin.getAllProducts();
      setProducts(refreshedProducts);
    } catch (error) {
      console.error("Error updating product:", error);
      throw error;
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    const productToDelete = products.find((product) => product.id === productId);
    if (!productToDelete) {
      throw new Error("Product not found.");
    }

    const now = Date.now();
    const deletedEntry: RecentlyDeletedProductEntry = {
      product: {
        ...productToDelete,
        status: "inactive",
      },
      deletedAt: new Date(now).toISOString(),
      purgeAt: new Date(now + RECENTLY_DELETED_RETENTION_MS).toISOString(),
    };

    try {
      await apiService.admin.updateProduct(productId, {
        is_active: false,
      });

      setProducts((prev) =>
        prev.map((product) =>
          product.id === productId
            ? { ...product, status: "inactive" }
            : product,
        ),
      );
      setRecentlyDeletedProducts((prev) => {
        const withoutExisting = prev.filter(
          (entry) => entry.product.id !== productId,
        );
        return [deletedEntry, ...withoutExisting];
      });
    } catch (error) {
      console.error("Error deleting product:", error);
      throw error;
    }
  };

  const handleRestoreDeletedProduct = async (productId: string) => {
    try {
      await apiService.admin.updateProduct(productId, {
        is_active: true,
      });

      setRecentlyDeletedProducts((prev) =>
        prev.filter((entry) => entry.product.id !== productId),
      );

      const refreshedProducts = await apiService.admin.getAllProducts();
      setProducts(refreshedProducts);
    } catch (error) {
      console.error("Error restoring product:", error);
      throw error;
    }
  };

  const handlePermanentlyDeleteProduct = async (productId: string) => {
    try {
      await apiService.admin.deleteProduct(productId);
      setRecentlyDeletedProducts((prev) =>
        prev.filter((entry) => entry.product.id !== productId),
      );
      setProducts((prev) => prev.filter((product) => product.id !== productId));
    } catch (error) {
      console.error("Error permanently deleting product:", error);
      throw error;
    }
  };

  const handleTogglePersonalized = async (
    productId: string,
    isPersonalized: boolean,
  ) => {
    try {
      const updatedProduct = await apiService.admin.updateProduct(productId, {
        is_personalized: isPersonalized,
      });
      setProducts((prev) =>
        prev.map((product) =>
          product.id === productId ? updatedProduct : product,
        ),
      );
    } catch (error) {
      console.error("Error toggling personalized status:", error);
      throw error; // Re-throw to handle in UI
    }
  };

  // User management handlers
  const handleAddUser = (userData: UserFormData) => {
    void (async () => {
      try {
        const createdUser = await apiService.admin.users.create(userData);
        setUsers((prev) => [createdUser, ...prev]);
      } catch (error) {
        console.error("Error adding user:", error);
      }
    })();
  };

  const handleUpdateUser = (userId: string, userData: UserFormData) => {
    void (async () => {
      try {
        const updatedUser = await apiService.admin.users.update(userId, userData);
        setUsers((prev) =>
          prev.map((user) => (user.id === userId ? updatedUser : user)),
        );
      } catch (error) {
        console.error("Error updating user:", error);
      }
    })();
  };

  const handleDeleteUser = (userId: string) => {
    void (async () => {
      try {
        await apiService.admin.users.delete(userId);
        setUsers((prev) => prev.filter((user) => user.id !== userId));
      } catch (error) {
        console.error("Error deleting user:", error);
      }
    })();
  };

  // Testimonial management handlers
  const handleToggleShowOnLanding = async (testimonialId: string) => {
    try {
      const updatedReview = await apiService.admin.reviews.toggleLanding(Number(testimonialId));
      setReviews((prev) =>
        prev.map((review) =>
          review.id === testimonialId
            ? mapReviewToAdminReview(updatedReview)
            : review,
        ),
      );
    } catch (error) {
      console.error("Error toggling landing visibility:", error);
    }
  };

  const handleApproveTestimonial = async (testimonialId: string) => {
    try {
      const updatedReview = await apiService.admin.reviews.approve(Number(testimonialId));
      setReviews((prev) =>
        prev.map((review) =>
          review.id === testimonialId
            ? mapReviewToAdminReview(updatedReview)
            : review,
        ),
      );
    } catch (error) {
      console.error("Error approving testimonial:", error);
    }
  };

  const handleRejectTestimonial = async (testimonialId: string) => {
    try {
      const updatedReview = await apiService.admin.reviews.reject(Number(testimonialId));
      setReviews((prev) =>
        prev.map((review) =>
          review.id === testimonialId
            ? mapReviewToAdminReview(updatedReview)
            : review,
        ),
      );
    } catch (error) {
      console.error("Error rejecting testimonial:", error);
    }
  };

  const handleDeleteTestimonial = (testimonialId: string) => {
    if (window.confirm("Are you sure you want to delete this testimonial?")) {
      void (async () => {
        try {
          await apiService.admin.reviews.delete(Number(testimonialId));
          setReviews((prev) => prev.filter((review) => review.id !== testimonialId));
        } catch (error) {
          console.error("Error deleting testimonial:", error);
        }
      })();
    }
  };

  // Review management handlers
  const handleApproveReview = async (reviewId: string) => {
    try {
      const updatedReview = await apiService.admin.reviews.approve(Number(reviewId));
      setReviews((prev) =>
        prev.map((review) =>
          review.id === reviewId
            ? mapReviewToAdminReview(updatedReview)
            : review,
        ),
      );
    } catch (error) {
      console.error("Error approving review:", error);
    }
  };

  const handleRejectReview = async (reviewId: string) => {
    try {
      const updatedReview = await apiService.admin.reviews.reject(Number(reviewId));
      setReviews((prev) =>
        prev.map((review) =>
          review.id === reviewId
            ? mapReviewToAdminReview(updatedReview)
            : review,
        ),
      );
    } catch (error) {
      console.error("Error rejecting review:", error);
    }
  };

  const handleDeleteReview = async (reviewId: string) => {
    if (window.confirm("Are you sure you want to delete this review?")) {
      try {
        await apiService.admin.reviews.delete(Number(reviewId));
        setReviews((prev) => prev.filter((review) => review.id !== reviewId));
      } catch (error) {
        console.error("Error deleting review:", error);
      }
    }
  };

  // Design management handlers
  const handleAddDesign = (designData: DesignFormData) => {
    const newDesign: Design = {
      ...designData,
      id: `design-${Date.now()}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setDesigns((prev) => [...prev, newDesign]);
  };

  const handleUpdateDesign = (designId: string, designData: DesignFormData) => {
    setDesigns((prev) =>
      prev.map((design) =>
        design.id === designId
          ? {
              ...designData,
              id: design.id,
              createdAt: design.createdAt,
              updatedAt: new Date().toISOString(),
            }
          : design,
      ),
    );
  };

  const handleDeleteDesign = (designId: string) => {
    setDesigns((prev) => prev.filter((design) => design.id !== designId));
  };

  const handleUpdateOrderStatus = async (
    orderId: number,
    status: string,
    adminNotes?: string,
  ) => {
    try {
      const updatedOrder = await apiService.admin.orders.updateStatus(orderId, {
        status,
        admin_notes: adminNotes,
      });

      setOrders((prev) =>
        prev.map((order) => (order.id === orderId ? updatedOrder : order)),
      );
    } catch (error) {
      console.error("Error updating order status:", error);
    }
  };

  const renderContent = () => {
    if (activeSection === "add-product") {
      return (
        <AddProductForm
          onProductAdded={() => handleSectionChange("products")}
        />
      );
    }

    if (activeSection === "add-variant") {
      return (
        <AddVariantForm products={visibleProducts} />
      );
    }

    if (loading) {
      return (
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
        </div>
      );
    }

    switch (activeSection) {
      case "dashboard":
        return <AdminDashboard stats={dashboardStats} />;
      case "activities":
        return <AdminSystemActivities />;
      case "products":
        return (
          <AdminProducts
            products={visibleProducts}
            onAddProduct={handleAddProduct}
            onUpdateProduct={handleUpdateProduct}
            onDeleteProduct={handleDeleteProduct}
            onTogglePersonalized={handleTogglePersonalized}
          />
        );
      case "recently-deleted":
        return (
          <AdminRecentlyDeletedProducts
            recentlyDeletedProducts={recentlyDeletedProducts}
            onRestoreProduct={handleRestoreDeletedProduct}
            onPermanentlyDeleteProduct={handlePermanentlyDeleteProduct}
          />
        );
      case "categories":
        return <AllCategoriesPage />;
      case "users":
        return (
          <AdminUsers
            users={users}
            isLoading={usersLoading}
            errorMessage={usersError}
            onAddUser={handleAddUser}
            onUpdateUser={handleUpdateUser}
            onDeleteUser={handleDeleteUser}
          />
        );
      case "orders":
        return (
          <AdminOrders
            orders={orders}
            isLoading={ordersLoading}
            onRefresh={fetchOrders}
            onUpdateStatus={handleUpdateOrderStatus}
          />
        );
      case "warehouses":
        return <AdminWarehouses />;
      case "designs":
        return (
          <AdminDesigns
            designs={designs}
            onAddDesign={handleAddDesign}
            onUpdateDesign={handleUpdateDesign}
            onDeleteDesign={handleDeleteDesign}
          />
        );
      case "testimonials":
        return (
          <AdminTestimonials
            testimonials={testimonials}
            onToggleShowOnLanding={handleToggleShowOnLanding}
            onApprove={handleApproveTestimonial}
            onReject={handleRejectTestimonial}
            onDelete={handleDeleteTestimonial}
          />
        );
      case "reviews":
        return (
          <AdminReviews
            reviews={reviews}
            isLoading={reviewsLoading}
            onApprove={handleApproveReview}
            onReject={handleRejectReview}
            onDelete={handleDeleteReview}
          />
        );
      case "settings":
        return <AdminSettings />;
      default:
        return null;
    }
  };

  return (
    <div className="h-screen bg-background overflow-hidden">
      {/* Sidebar */}
      <AdminSidebar
        activeSection={activeSection}
        onSectionChange={handleSectionChange}
        onCollapseChange={setIsSidebarCollapsed}
      />

      {/* Main Content */}
      <div
        className={`flex-1 flex flex-col min-w-0 h-full ${
          isSidebarCollapsed ? "lg:ml-20" : "lg:ml-64"
        }`}
      >
        {/* Top Bar */}
        <div className="h-16 bg-background border-b border-border/50 flex items-center justify-between px-6">
          {/* Left side - Search */}
          <div className="flex items-center gap-6">
            <div className="relative w-80">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search products, orders, customers..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-input/30 rounded-lg bg-background text-sm focus:outline-none focus:ring-1 focus:ring-primary/30 focus:border-primary transition-all duration-200 placeholder:text-muted-foreground/50"
              />
            </div>
          </div>

          {/* Right side - Theme Toggle and Notifications */}
          <div className="flex items-center gap-3">
            {/* Theme Toggle */}
            <button
              onClick={handleThemeToggle}
              className="p-2 hover:bg-muted/50 rounded-lg transition-all duration-200 group"
              title={
                isDarkMode ? "Switch to light mode" : "Switch to dark mode"
              }
            >
              {isDarkMode ? (
                <Sun className="w-5 h-5 text-muted-foreground group-hover:text-amber-500 transition-colors" />
              ) : (
                <Moon className="w-5 h-5 text-muted-foreground group-hover:text-blue-500 transition-colors" />
              )}
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => setShowNotifications(!showNotifications)}
                className="relative p-2 hover:bg-muted/50 rounded-lg transition-all duration-200 group"
              >
                <Bell className="w-5 h-5 text-muted-foreground group-hover:text-blue-500 transition-colors" />
                {mockNotifications.filter((n) => !n.read).length > 0 && (
                  <span className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 text-white text-xs rounded-full flex items-center justify-center font-semibold">
                    {mockNotifications.filter((n) => !n.read).length > 9
                      ? "9+"
                      : mockNotifications.filter((n) => !n.read).length}
                  </span>
                )}
              </button>

              {/* Notifications Dropdown */}
              {showNotifications && (
                <div className="absolute right-0 top-full mt-2 w-80 bg-card border border-border rounded-lg shadow-lg z-50">
                  <div className="p-4 border-b border-border">
                    <div className="flex items-center justify-between">
                      <h3 className="font-semibold text-foreground">
                        Notifications
                      </h3>
                      <span className="text-xs bg-red-100 text-red-700 dark:bg-red-900/20 dark:text-red-400 px-2 py-1 rounded-full">
                        {mockNotifications.filter((n) => !n.read).length} new
                      </span>
                    </div>
                  </div>
                  <div className="max-h-96 overflow-y-auto">
                    {mockNotifications.slice(0, 5).map((notification) => (
                      <div
                        key={notification.id}
                        className="p-4 border-b border-border/30 last:border-0 hover:bg-muted/30"
                      >
                        <div className="flex items-start gap-3">
                          <div
                            className={`w-2 h-2 rounded-full mt-2 ${
                              notification.read ? "bg-muted" : "bg-blue-500"
                            }`}
                          />
                          <div className="flex-1">
                            <p className="text-sm text-foreground">
                              {notification.message}
                            </p>
                            <p className="text-xs text-muted-foreground mt-1">
                              {new Date(
                                notification.timestamp,
                              ).toLocaleTimeString()}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Content */}
        <main className="flex-1 p-6 overflow-y-auto overflow-x-hidden">
          {renderContent()}
        </main>
      </div>
    </div>
  );
}
