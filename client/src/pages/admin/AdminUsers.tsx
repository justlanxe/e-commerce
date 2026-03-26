import { useState } from "react";
import { UserTable } from "../../components/admin/UserTable";
import { UserModal } from "../../components/admin/UserModal";
import type { User, UserFormData } from "../../types/admin";

interface AdminUsersProps {
  users: User[];
  isLoading?: boolean;
  errorMessage?: string | null;
  onAddUser: (userData: UserFormData) => void;
  onUpdateUser: (userId: string, userData: UserFormData) => void;
  onDeleteUser: (userId: string) => void;
}

export function AdminUsers({
  users,
  isLoading = false,
  errorMessage = null,
  onAddUser,
  onUpdateUser,
  onDeleteUser,
}: AdminUsersProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"add" | "edit" | "view">("add");
  const [selectedUser, setSelectedUser] = useState<User | undefined>();

  const handleAddUser = () => {
    setSelectedUser(undefined);
    setModalMode("add");
    setModalOpen(true);
  };

  const handleEditUser = (user: User) => {
    setSelectedUser(user);
    setModalMode("edit");
    setModalOpen(true);
  };

  const handleViewUser = (user: User) => {
    setSelectedUser(user);
    setModalMode("view");
    setModalOpen(true);
  };

  const handleDeleteUser = (userId: string) => {
    if (window.confirm("Are you sure you want to delete this user?")) {
      onDeleteUser(userId);
    }
  };

  const handleSaveUser = (userData: UserFormData) => {
    if (modalMode === "add") {
      onAddUser(userData);
    } else if (modalMode === "edit" && selectedUser) {
      onUpdateUser(selectedUser.id, userData);
    }
    setModalOpen(false);
  };

  const handleCloseModal = () => {
    setModalOpen(false);
    setSelectedUser(undefined);
  };

  return (
    <>
      <UserTable
        users={users}
        isLoading={isLoading}
        errorMessage={errorMessage}
        onEdit={handleEditUser}
        onDelete={handleDeleteUser}
        onView={handleViewUser}
        onAddUser={handleAddUser}
      />

      <UserModal
        isOpen={modalOpen}
        onClose={handleCloseModal}
        onSave={handleSaveUser}
        user={selectedUser}
        mode={modalMode}
      />
    </>
  );
}
