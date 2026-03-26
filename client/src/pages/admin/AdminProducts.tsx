import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ProductTable } from "../../components/admin/ProductTable";
import { ProductModal } from "../../components/admin/ProductModal";
import type { Product, ProductFormData } from "../../types/admin";

interface AdminProductsProps {
  products: Product[];
  onUpdateProduct: (
    productId: string,
    productData: ProductFormData,
  ) => Promise<void>;
  onDeleteProduct: (productId: string) => void;
  onAddProduct: (productData: ProductFormData) => Promise<void>;
  onTogglePersonalized: (productId: string, isPersonalized: boolean) => void;
}

export function AdminProducts({
  products,
  onUpdateProduct,
  onDeleteProduct,
  onAddProduct,
  onTogglePersonalized,
}: AdminProductsProps) {
  const navigate = useNavigate();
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

  const handleAddProduct = () => {
    navigate("/admin/add-product");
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

  const handleDelete = (productId: string) => {
    if (window.confirm("Are you sure you want to delete this product?")) {
      onDeleteProduct(productId);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-foreground">Products</h1>
        <p className="text-muted-foreground">
          Manage your product inventory and listings.
        </p>
      </div>

      {/* Product Table */}
      <ProductTable
        products={products}
        onEdit={handleEdit}
        onDelete={handleDelete}
        onView={handleView}
        onAddProduct={handleAddProduct}
        onTogglePersonalized={onTogglePersonalized}
      />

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
