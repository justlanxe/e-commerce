import { useState } from "react";
import { Plus } from "lucide-react";
import { ProductTable } from "../../components/admin/ProductTable";
import { ProductModal } from "../../components/admin/ProductModal";
import { AddTemplateModal } from "../../components/admin/AddTemplateModal";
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
}

export function AdminProducts({
  products,
  onUpdateProduct,
  onDeleteProduct,
  onAddProduct,
  onTogglePersonalized,
  canDeleteProducts,
}: AdminProductsProps) {
  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false);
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
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Products</h1>
          <p className="text-muted-foreground">
            Manage your product inventory and listings.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setIsTemplateModalOpen(true)}
          className="inline-flex items-center justify-center gap-2 self-start rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-zinc-800 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-100"
        >
          <Plus className="h-4 w-4" />
          Add Template
        </button>
      </div>

      {/* Product Table */}
      <ProductTable
        products={products}
        onEdit={handleEdit}
        onDelete={handleDelete}
        onView={handleView}
        onTogglePersonalized={onTogglePersonalized}
        canDelete={canDeleteProducts}
      />

      {/* Product Modal */}
      <ProductModal
        isOpen={modalState.isOpen}
        onClose={handleCloseModal}
        onSave={handleSaveProduct}
        product={modalState.product}
        mode={modalState.mode}
      />

      <AddTemplateModal
        isOpen={isTemplateModalOpen}
        onClose={() => setIsTemplateModalOpen(false)}
      />
    </div>
  );
}
