import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Package, CheckCircle2, Paintbrush, PackageX } from "lucide-react";
import { ProductTable } from "../../components/admin/ProductTable";
import { ProductModal } from "../../components/admin/ProductModal";
import {
  useAdminAllProducts,
  useAdminCreateProduct,
  useAdminUpdateProduct,
} from "../../hooks/useAdmin";
import type { Product, ProductFormData } from "../../types/admin";

interface AdminProductsProps {
  canDeleteProducts: boolean;
  canEditProducts: boolean;
  canEditCustomizableImages?: boolean;
  onDeleteProduct?: (productId: string) => Promise<void>;
}

// Sale fields travel as null (not omitted) when cleared, so the server
// actually unsets them instead of leaving the previous sale in place.
const saleFieldsPayload = (productData: {
  discountPrice?: number;
  saleStartsAt?: string | null;
  saleEndsAt?: string | null;
}) => ({
  sale_price:
    productData.discountPrice != null && !Number.isNaN(productData.discountPrice)
      ? productData.discountPrice
      : null,
  sale_starts_at: productData.saleStartsAt
    ? new Date(productData.saleStartsAt).toISOString()
    : null,
  sale_ends_at: productData.saleEndsAt
    ? new Date(productData.saleEndsAt).toISOString()
    : null,
});

export function AdminProducts({
  canDeleteProducts,
  canEditProducts = true,
  canEditCustomizableImages = false,
  onDeleteProduct,
}: AdminProductsProps) {
  const navigate = useNavigate();
  const { data: products = [] } = useAdminAllProducts();
  const createProductMutation = useAdminCreateProduct();
  const updateProductMutation = useAdminUpdateProduct();

  const stats = useMemo(() => ({
    total: products.length,
    active: products.filter((p) => p.status === "active").length,
    customizable: products.filter((p) => p.isCustomizable).length,
    outOfStock: products.filter((p) => p.status === "out-of-stock").length,
  }), [products]);

  const [modalState, setModalState] = useState<{
    isOpen: boolean;
    mode: "add" | "edit" | "view";
    product?: Product;
  }>({
    isOpen: false,
    mode: "add",
  });

  const handleEdit = (product: Product) => {
    setModalState({
      isOpen: true,
      mode: "edit",
      product,
    });
  };

  const handleView = (product: Product) => {
    setModalState({
      isOpen: true,
      mode: "view",
      product,
    });
  };

  const handleCloseModal = () => {
    setModalState({
      isOpen: false,
      mode: "add",
    });
  };

  const handleSaveProduct = async (productData: ProductFormData) => {
    if (modalState.mode === "add") {
      const parsedCategoryId = Number(productData.category);
      const categoryId = Number.isFinite(parsedCategoryId) && parsedCategoryId > 0
        ? parsedCategoryId
        : undefined;
      const categorySlug = categoryId ? undefined : productData.category;

      if (!categoryId && !categorySlug) {
        return;
      }

      await createProductMutation.mutateAsync({
        name: productData.name,
        description: productData.description,
        category_id: categoryId,
        category_slug: categorySlug,
        base_price: productData.price,
        ...saleFieldsPayload(productData),
        image_url: productData.image || "",
        status: productData.status || "active",
        is_active: productData.status === "active",
        allow_preorder: Boolean(productData.allowPreorder),
        preorder_message: productData.allowPreorder
          ? (productData.preorderMessage || "")
          : "",
        material: productData.material || "wood",
        total_sold: Number(productData.totalSold || 0),
        is_customizable: Boolean(productData.isCustomizable),
        customization_display_name: productData.customizationDisplayName || "",
        customization_preview_image_url: productData.customizationPreviewImageUrl || "",
        customization_supports_3d: Boolean(productData.customizationSupports3d),
        customization_3d_model_url: productData.customizationSupports3d ? (productData.customization3dModelUrl || "") : "",
        customization_available_images: productData.customizationAvailableImages || [],
      });
      handleCloseModal();
      navigate("/admin/products");
      return;
    }

    if (modalState.mode === "edit" && modalState.product) {
      // Roles limited to canEditCustomizableImages (no full canEditProducts)
      // only see the 3D Preview and Customizable Pictures fields unlocked in
      // the modal — send just those, so the server's matching role check
      // (which rejects any other field) doesn't reject the whole save.
      const data = canEditProducts
        ? {
            name: productData.name,
            description: productData.description,
            category_id: Number(productData.category) || undefined,
            base_price: productData.price,
            ...saleFieldsPayload(productData),
            image_url: productData.image || "",
            image_urls: productData.images || [],
            status: productData.status || "active",
            is_active: productData.status === "active",
            allow_preorder: Boolean(productData.allowPreorder),
            preorder_message: productData.allowPreorder ? (productData.preorderMessage || "") : "",
            material: productData.material || "wood",
            is_customizable: Boolean(productData.isCustomizable),
            customization_display_name: productData.customizationDisplayName || "",
            customization_preview_image_url: productData.customizationPreviewImageUrl || "",
            customization_supports_3d: Boolean(productData.customizationSupports3d),
            customization_3d_model_url: productData.customizationSupports3d ? (productData.customization3dModelUrl || "") : "",
            customization_available_images: productData.customizationAvailableImages || [],
            total_sold: Number(productData.totalSold || 0),
          }
        : {
            is_customizable: Boolean(productData.isCustomizable),
            customization_supports_3d: Boolean(productData.customizationSupports3d),
            customization_3d_model_url: productData.customizationSupports3d ? (productData.customization3dModelUrl || "") : "",
            customization_available_images: productData.customizationAvailableImages || [],
          };

      await updateProductMutation.mutateAsync({
        id: modalState.product.id,
        data,
      });
      handleCloseModal();
    }
  };

  const handleDelete = async (productId: string) => {
    if (!canDeleteProducts) {
      return;
    }
    if (onDeleteProduct) {
      await onDeleteProduct(productId);
    }
  };

  const handleTogglePersonalized = async (productId: string, isPersonalized: boolean) => {
    await updateProductMutation.mutateAsync({
      id: productId,
      data: { is_personalized: isPersonalized },
    });
  };

  return (
    <div className="space-y-6">
      <section className="bg-card/95 backdrop-blur-md rounded-2xl border border-border/50 shadow-xl overflow-hidden">
        <div className="p-8 border-b border-border/50 bg-gradient-to-r from-primary/5 to-transparent">
          <h2 className="text-2xl font-bold text-foreground flex items-center gap-3">
            <Package className="w-6 h-6 text-primary" />
            Product Management
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            Manage your product inventory, pricing, and availability
          </p>
        </div>

        <div className="p-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-card p-5 rounded-lg border">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Total Products</p>
              <div className="flex items-center gap-2 mt-2">
                <Package className="w-4 h-4 text-muted-foreground" />
                <p className="text-2xl font-bold text-foreground">{stats.total}</p>
              </div>
            </div>
            <div className="bg-card p-5 rounded-lg border">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Active</p>
              <div className="flex items-center gap-2 mt-2">
                <CheckCircle2 className="w-4 h-4 text-green-500" />
                <p className="text-2xl font-bold text-green-600 dark:text-green-400">{stats.active}</p>
              </div>
            </div>
            <div className="bg-card p-5 rounded-lg border">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Customizable</p>
              <div className="flex items-center gap-2 mt-2">
                <Paintbrush className="w-4 h-4 text-blue-500" />
                <p className="text-2xl font-bold text-blue-600 dark:text-blue-400">{stats.customizable}</p>
              </div>
            </div>
            <div className="bg-card p-5 rounded-lg border">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Out of Stock</p>
              <div className="flex items-center gap-2 mt-2">
                <PackageX className="w-4 h-4 text-red-500" />
                <p className={`text-2xl font-bold ${stats.outOfStock > 0 ? "text-red-600 dark:text-red-400" : "text-foreground"}`}>
                  {stats.outOfStock}
                </p>
              </div>
            </div>
          </div>

          <ProductTable
            products={products}
            onEdit={handleEdit}
            onDelete={handleDelete}
            onView={handleView}
            onTogglePersonalized={handleTogglePersonalized}
            canDelete={canDeleteProducts}
            canEdit={canEditProducts || canEditCustomizableImages}
          />
        </div>
      </section>

      <ProductModal
        isOpen={modalState.isOpen}
        onClose={handleCloseModal}
        onSave={handleSaveProduct}
        product={modalState.product}
        mode={modalState.mode}
        restrictedToImagesOnly={!canEditProducts && canEditCustomizableImages}
      />
    </div>
  );
}
