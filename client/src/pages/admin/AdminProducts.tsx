import { useMemo, useState } from "react";
import { Package, CheckCircle2, Paintbrush, PackageX } from "lucide-react";
import { ProductTable } from "../../components/admin/ProductTable";
import { ProductModal } from "../../components/admin/ProductModal";
import type { Product, ProductFormData } from "../../types/admin";

interface AdminProductsProps {
  products: Product[];
  onUpdateProduct: (
    productId: string,
    productData: ProductFormData,
  ) => Promise<void>;
  onDeleteProduct: (productId: string) => Promise<void>;
  onAddProduct: (productData: ProductFormData) => Promise<void>;
  onTogglePersonalized: (productId: string, isPersonalized: boolean) => void;
  canDeleteProducts: boolean;
  canEditProducts?: boolean;
}

export function AdminProducts({
  products,
  onUpdateProduct,
  onDeleteProduct,
  onAddProduct,
  onTogglePersonalized,
  canDeleteProducts,
  canEditProducts = true,
}: AdminProductsProps) {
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
      await onAddProduct(productData);
      handleCloseModal();
      return;
    }

    if (modalState.mode === "edit" && modalState.product) {
      await onUpdateProduct(modalState.product.id, productData);
      handleCloseModal();
    }
  };

  const handleDelete = async (productId: string) => {
    if (!canDeleteProducts) {
      return;
    }

    await onDeleteProduct(productId);
  };

  return (
    <div className="space-y-6">
      <section className="bg-card/95 backdrop-blur-md rounded-2xl border border-border/50 shadow-xl overflow-hidden">
        {/* Header */}
        <div className="p-8 border-b border-border/50 bg-gradient-to-r from-primary/5 to-transparent">
          <h2 className="text-2xl font-bold text-foreground flex items-center gap-3">
            <Package className="w-6 h-6 text-primary" />
            Product Management
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            Manage your product inventory, pricing, and availability
          </p>
        </div>

        {/* Body */}
        <div className="p-6 space-y-6">
          {/* Stats Row */}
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

          {/* Product Table */}
          <ProductTable
            products={products}
            onEdit={handleEdit}
            onDelete={handleDelete}
            onView={handleView}
            onTogglePersonalized={onTogglePersonalized}
            canDelete={canDeleteProducts}
            canEdit={canEditProducts}
          />
        </div>
      </section>

      {/* Product Modal */}
      <ProductModal
        isOpen={modalState.isOpen}
        onClose={handleCloseModal}
        onSave={handleSaveProduct}
        product={modalState.product}
        mode={modalState.mode}
      />
    </div>
  );
}
