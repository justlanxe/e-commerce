import { useState, useEffect, useCallback } from "react";
import { KeyRound, Clock, ChevronDown } from "lucide-react";
import { UserTable } from "../../components/admin/UserTable";
import { UserModal } from "../../components/admin/UserModal";
import { apiService } from "../../services/api";
import { Spinner } from "../../components/ui/Loading";
import AdminActionButton from "../../components/admin/AdminActionButton";
import type { User, UserFormData } from "../../types/admin";

interface ResetRequest {
  id: number;
  userId: number;
  email: string;
  name: string;
  reason: string;
  status: "pending" | "approved" | "denied";
  adminNote: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

interface AdminUsersProps {
  mode: "customers" | "staffs";
  users: User[];
  isLoading?: boolean;
  errorMessage?: string | null;
  onAddUser: (userData: UserFormData) => void;
  onUpdateUser: (userId: string, userData: UserFormData) => void;
  onDeleteUser: (userId: string) => void;
  canManageUsers: boolean;
  canAddUsers?: boolean;
  canViewSpendData?: boolean;
}

export function AdminUsers({
  mode,
  users,
  isLoading = false,
  errorMessage = null,
  onAddUser,
  onUpdateUser,
  onDeleteUser,
  canManageUsers,
  canAddUsers = true,
  canViewSpendData = true,
}: AdminUsersProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"add" | "edit" | "view">("add");
  const [selectedUser, setSelectedUser] = useState<User | undefined>();

  // Password reset requests (staffs mode only)
  const [resetRequests, setResetRequests] = useState<ResetRequest[]>([]);
  const [resetLoading, setResetLoading] = useState(false);
  const [resetActionLoading, setResetActionLoading] = useState<number | null>(null);
  const [resetExpanded, setResetExpanded] = useState(true);

  const fetchResetRequests = useCallback(async () => {
    setResetLoading(true);
    try {
      const data = (await apiService.getPasswordResetRequests("pending")) as ResetRequest[];
      setResetRequests(data);
    } catch {
      setResetRequests([]);
    } finally {
      setResetLoading(false);
    }
  }, []);

  useEffect(() => {
    if (mode !== "staffs" || !canManageUsers) return;
    void fetchResetRequests();
    const interval = setInterval(() => void fetchResetRequests(), 60_000);
    return () => clearInterval(interval);
  }, [mode, canManageUsers, fetchResetRequests]);

  const handleResetAction = async (id: number, action: "approve" | "deny") => {
    setResetActionLoading(id);
    try {
      await apiService.reviewPasswordResetRequest(id, action);
      await fetchResetRequests();
    } catch {
      // silently fail
    } finally {
      setResetActionLoading(null);
    }
  };

  const handleAddUser = () => {
    if (!canAddUsers) {
      return;
    }

    setSelectedUser(undefined);
    setModalMode("add");
    setModalOpen(true);
  };

  const handleEditUser = (user: User) => {
    if (!canManageUsers) {
      return;
    }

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
    if (!canManageUsers) {
      return;
    }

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

  const handleResetPassword = async (user: User) => {
    if (
      !window.confirm(
        `Reset password for "${user.name}" (${user.email}) to the default OPC1985!?`,
      )
    )
      return;
    try {
      await apiService.adminResetUserPassword(Number(user.id));
      alert(
        "Password has been reset to OPC1985! The user will be prompted to change it on next login.",
      );
    } catch {
      alert("Failed to reset password. Please try again.");
    }
  };

  const resetRequestsBanner =
    mode === "staffs" && canManageUsers && resetRequests.length > 0 ? (
      <div className="mx-6 mt-4 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20 overflow-hidden">
        <button
          onClick={() => setResetExpanded((p) => !p)}
          className="w-full flex items-center justify-between px-4 py-3 hover:bg-amber-100/50 dark:hover:bg-amber-900/20 transition-colors"
        >
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span className="text-sm font-medium text-amber-800 dark:text-amber-200">
              Password Reset Requests
            </span>
            <span className="px-1.5 py-0.5 rounded-full text-xs font-semibold bg-amber-200 dark:bg-amber-800 text-amber-800 dark:text-amber-200">
              {resetRequests.length}
            </span>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-amber-600 dark:text-amber-400 transition-transform duration-200 ${
              resetExpanded ? "rotate-180" : ""
            }`}
          />
        </button>

        {resetExpanded && (
          <div className="px-4 pb-3 space-y-2">
            {resetLoading ? (
              <div className="flex justify-center py-4">
                <Spinner size="sm" />
              </div>
            ) : (
              resetRequests.map((req) => (
                <div
                  key={req.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-lg bg-white dark:bg-card border border-border"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium text-foreground text-sm">{req.name}</span>
                      <span className="text-xs text-muted-foreground">({req.email})</span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300">
                        <Clock className="w-3 h-3" /> Pending
                      </span>
                    </div>
                    {req.reason && (
                      <p className="text-xs text-muted-foreground mt-1 italic">"{req.reason}"</p>
                    )}
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {new Date(req.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <AdminActionButton
                      variant="approve"
                      onClick={() => handleResetAction(req.id, "approve")}
                      disabled={resetActionLoading === req.id}
                      loading={resetActionLoading === req.id}
                      title="Approve — resets password to OPC1985!"
                    />
                    <AdminActionButton
                      variant="reject"
                      onClick={() => handleResetAction(req.id, "deny")}
                      disabled={resetActionLoading === req.id}
                      title="Deny request"
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    ) : undefined;

  return (
    <>
      <UserTable
        mode={mode}
        users={users}
        isLoading={isLoading}
        errorMessage={errorMessage}
        onEdit={handleEditUser}
        onDelete={handleDeleteUser}
        onView={handleViewUser}
        onAddUser={handleAddUser}
        onResetPassword={handleResetPassword}
        canManageUsers={canManageUsers}
        canAddUsers={canAddUsers}
        canViewSpendData={canViewSpendData}
        belowStats={resetRequestsBanner}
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
