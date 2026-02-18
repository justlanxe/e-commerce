import { useState } from "react";
import { DesignTable } from "../../components/admin/DesignTable";
import { DesignModal } from "../../components/admin/DesignModal";
import type { Design, DesignFormData } from "../../types/admin";

interface AdminDesignsProps {
  designs: Design[];
  onAddDesign: (designData: DesignFormData) => void;
  onUpdateDesign: (designId: string, designData: DesignFormData) => void;
  onDeleteDesign: (designId: string) => void;
}

export function AdminDesigns({
  designs,
  onAddDesign,
  onUpdateDesign,
  onDeleteDesign,
}: AdminDesignsProps) {
  const [modalState, setModalState] = useState<{
    isOpen: boolean;
    mode: "add" | "edit" | "view";
    design?: Design;
  }>({
    isOpen: false,
    mode: "add",
  });

  const handleEdit = (design: Design) => {
    setModalState({
      isOpen: true,
      mode: "edit",
      design,
    });
  };

  const handleView = (design: Design) => {
    setModalState({
      isOpen: true,
      mode: "view",
      design,
    });
  };

  const handleAddDesign = () => {
    setModalState({
      isOpen: true,
      mode: "add",
    });
  };

  const handleCloseModal = () => {
    setModalState({
      isOpen: false,
      mode: "add",
    });
  };

  const handleSaveDesign = (designData: DesignFormData) => {
    if (modalState.mode === "add") {
      onAddDesign(designData);
    } else if (modalState.mode === "edit" && modalState.design) {
      onUpdateDesign(modalState.design.id, designData);
    }
    handleCloseModal();
  };

  const handleDelete = (designId: string) => {
    onDeleteDesign(designId);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-foreground">Designs</h1>
        <p className="text-muted-foreground">
          Manage your universal pre-made design templates.
        </p>
      </div>

      {/* Design Table */}
      <DesignTable
        designs={designs}
        onEdit={handleEdit}
        onDelete={handleDelete}
        onView={handleView}
        onAddDesign={handleAddDesign}
      />

      {/* Design Modal */}
      <DesignModal
        isOpen={modalState.isOpen}
        onClose={handleCloseModal}
        onSave={handleSaveDesign}
        design={modalState.design}
        mode={modalState.mode}
      />
    </div>
  );
}

export default AdminDesigns;
