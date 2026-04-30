import { useState } from "react";
import {
  Search,
  Plus,
  Edit,
  Trash2,
  Eye,
  Users,
  AlertCircle,
  Shield,
  Ban,
  CheckCircle,
  Calendar,
  PhilippinePeso,
  ShoppingBag,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
} from "lucide-react";
import type { User } from "../../types/admin";
import Avatar from "../../components/Avatar";

interface UserTableProps {
  users: User[];
  isLoading?: boolean;
  errorMessage?: string | null;
  onEdit: (user: User) => void;
  onDelete: (userId: string) => void;
  onView: (user: User) => void;
  onAddUser: () => void;
  canManageUsers?: boolean;
  canAddUsers?: boolean;
  canViewSpendData?: boolean;
}

export function UserTable({
  users,
  isLoading = false,
  errorMessage = null,
  onEdit,
  onDelete,
  onView,
  onAddUser,
  canManageUsers = true,
  canAddUsers = true,
  canViewSpendData = true,
}: UserTableProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedRole, setSelectedRole] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(8);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const roles = ["customer", "admin", "super-admin", "manager"];
  const statuses = ["active", "inactive", "suspended"];

  const filteredUsers = users.filter((user) => {
    const matchesSearch =
      user.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      user.email.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesRole = selectedRole === "all" || user.role === selectedRole;
    const matchesStatus =
      selectedStatus === "all" || user.status === selectedStatus;

    return matchesSearch && matchesRole && matchesStatus;
  });

  // Pagination calculations
  const totalPages = Math.ceil(filteredUsers.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const paginatedUsers = filteredUsers.slice(startIndex, endIndex);

  // Reset to first page when filters change
  const handleFilterChange = (type: string, value: string) => {
    setCurrentPage(1);
    if (type === "search") setSearchTerm(value);
    if (type === "role") setSelectedRole(value);
    if (type === "status") setSelectedStatus(value);
  };

  const handlePageChange = (page: number) => {
    setCurrentPage(Math.max(1, Math.min(page, totalPages)));
  };

  const handleItemsPerPageChange = (value: number) => {
    setItemsPerPage(value);
    setCurrentPage(1);
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "active":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-full bg-green-100 text-green-700 dark:bg-green-900/20 dark:text-green-400">
            <CheckCircle className="w-3 h-3" />
            Active
          </span>
        );
      case "inactive":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-full bg-gray-100 text-gray-700 dark:bg-gray-900/20 dark:text-gray-400">
            <AlertCircle className="w-3 h-3" />
            Inactive
          </span>
        );
      case "suspended":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-full bg-red-100 text-red-700 dark:bg-red-900/20 dark:text-red-400">
            <Ban className="w-3 h-3" />
            Suspended
          </span>
        );
      default:
        return null;
    }
  };

  const getRoleBadge = (role: string) => {
    switch (role) {
      case "super-admin":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-full bg-purple-100 text-purple-700 dark:bg-purple-900/20 dark:text-purple-400">
            <Shield className="w-3 h-3" />
            Super Admin
          </span>
        );
      case "admin":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-full bg-blue-100 text-blue-700 dark:bg-blue-900/20 dark:text-blue-400">
            <Shield className="w-3 h-3" />
            Admin
          </span>
        );
      case "manager":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-full bg-orange-100 text-orange-700 dark:bg-orange-900/20 dark:text-orange-400">
            <Shield className="w-3 h-3" />
            Manager
          </span>
        );
      case "customer":
        return (
          <span className="px-2 py-1 text-xs font-medium rounded-full bg-gray-100 text-gray-700 dark:bg-gray-900/20 dark:text-gray-400">
            Customer
          </span>
        );
      default:
        return null;
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-PH", {
      style: "currency",
      currency: "PHP",
    }).format(amount);
  };

  return (
    <div className="bg-card/95 backdrop-blur-md rounded-2xl border border-border/50 shadow-xl overflow-hidden">
      {/* Header */}
      <div className="p-8 border-b border-border/50 bg-gradient-to-r from-primary/5 to-transparent">
        <div className="flex flex-col lg:flex-row gap-6 items-start lg:items-center justify-between">
          <div className="space-y-2">
            <h3 className="text-2xl font-bold text-foreground flex items-center gap-3">
              <Users className="w-6 h-6 text-primary" />
              User Management
            </h3>
            <p className="text-sm text-muted-foreground">
              Manage user accounts and view customer statistics
            </p>
          </div>

          {canAddUsers ? (
            <button
              onClick={onAddUser}
              className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-all duration-200 hover:scale-105 shadow-lg hover:shadow-xl font-medium"
            >
              <Plus className="w-4 h-4" />
              Add User
            </button>
          ) : null}
        </div>
      </div>

      {/* Filters */}
      <div className="p-6 border-b border-border/30 bg-muted/10">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
            <input
              type="text"
              placeholder="Search users..."
              value={searchTerm}
              onChange={(e) => handleFilterChange("search", e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring text-sm"
            />
          </div>

          <select
            value={selectedRole}
            onChange={(e) => handleFilterChange("role", e.target.value)}
            title="Filter by role"
            className="px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring text-sm"
          >
            <option value="all">All Roles</option>
            {roles.map((role) => (
              <option key={role} value={role}>
                {role
                  .split("-")
                  .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
                  .join(" ")}
              </option>
            ))}
          </select>

          <select
            value={selectedStatus}
            onChange={(e) => handleFilterChange("status", e.target.value)}
            title="Filter by status"
            className="px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring text-sm"
          >
            <option value="all">All Statuses</option>
            {statuses.map((status) => (
              <option key={status} value={status}>
                {status.charAt(0).toUpperCase() + status.slice(1)}
              </option>
            ))}
          </select>

          <select
            value={itemsPerPage}
            onChange={(e) => handleItemsPerPageChange(Number(e.target.value))}
            title="Items per page"
            className="px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring text-sm"
          >
            <option value={5}>5 per page</option>
            <option value={10}>10 per page</option>
            <option value={25}>25 per page</option>
            <option value={50}>50 per page</option>
          </select>

          <div className="text-sm text-muted-foreground flex items-center justify-end">
            {filteredUsers.length > 0 ? (
              <>
                Showing {startIndex + 1}-
                {Math.min(endIndex, filteredUsers.length)} of{" "}
                {filteredUsers.length}
              </>
            ) : (
              "No users found"
            )}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="bg-muted/30 border-b border-border">
            <tr>
              <th className="text-left p-4 font-medium text-sm text-muted-foreground">
                User
              </th>
              <th className="text-left p-4 font-medium text-sm text-muted-foreground">
                Role
              </th>
              <th className="text-left p-4 font-medium text-sm text-muted-foreground">
                Status
              </th>
              <th className="text-left p-4 font-medium text-sm text-muted-foreground">
                Orders
              </th>
              <th className="text-left p-4 font-medium text-sm text-muted-foreground">
                Completed
              </th>
              <th className="text-left p-4 font-medium text-sm text-muted-foreground">
                Cancelled
              </th>
              {canViewSpendData ? (
                <th className="text-left p-4 font-medium text-sm text-muted-foreground">
                  Total Spend
                </th>
              ) : null}
              <th className="text-left p-4 font-medium text-sm text-muted-foreground">
                Joined
              </th>
              <th className="text-left p-4 font-medium text-sm text-muted-foreground">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {paginatedUsers.map((user) => (
              <tr key={user.id} className="hover:bg-muted/30 transition-colors">
                <td className="p-4">
                  <div className="flex items-center gap-3">
                    <Avatar src={user.avatar} name={user.name} size="size-10" />
                    <div>
                      <p className="font-medium text-foreground">{user.name}</p>
                      <p className="text-sm text-muted-foreground">
                        {user.email}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="p-4">{getRoleBadge(user.role)}</td>
                <td className="p-4">{getStatusBadge(user.status)}</td>
                <td className="p-4">
                  <div className="flex items-center gap-1">
                    <ShoppingBag className="w-4 h-4 text-muted-foreground" />
                    <span className="font-medium">{user.totalOrders}</span>
                  </div>
                </td>
                <td className="p-4">
                  <span className="font-medium text-emerald-600 dark:text-emerald-400">
                    {user.completedOrders ?? 0}
                  </span>
                </td>
                <td className="p-4">
                  <span className="font-medium text-red-600 dark:text-red-400">
                    {user.cancelledOrders ?? 0}
                  </span>
                </td>
                {canViewSpendData ? (
                  <td className="p-4">
                    <div className="flex items-center gap-1">
                      <PhilippinePeso className="w-4 h-4 text-muted-foreground" />
                      <span className="font-medium">
                        {formatCurrency(user.totalSpent)}
                      </span>
                    </div>
                  </td>
                ) : null}
                <td className="p-4">
                  <div className="flex items-center gap-1 text-sm text-muted-foreground">
                    <Calendar className="w-4 h-4" />
                    {formatDate(user.createdAt)}
                  </div>
                </td>
                <td className="p-4">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => onView(user)}
                      className="p-2 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-all duration-200 hover:scale-105 group"
                      title="View user"
                    >
                      <Eye className="w-4 h-4 text-blue-600 group-hover:text-blue-700" />
                    </button>
                    {canManageUsers ? (
                      <button
                        onClick={() => onEdit(user)}
                        className="p-2 hover:bg-amber-50 dark:hover:bg-amber-900/20 rounded-lg transition-all duration-200 hover:scale-105 group"
                        title="Edit user"
                      >
                        <Edit className="w-4 h-4 text-amber-600 group-hover:text-amber-700" />
                      </button>
                    ) : null}
                    {canManageUsers ? (
                      <button
                        onClick={async () => {
                          if (
                            window.confirm(
                              `Are you sure you want to delete user "${user.name}"? This action cannot be undone.`,
                            )
                          ) {
                            try {
                              setDeletingId(user.id);
                              await onDelete(user.id);
                            } catch (error) {
                              console.error("Failed to delete user:", error);
                              alert("Failed to delete user. Please try again.");
                            } finally {
                              setDeletingId(null);
                            }
                          }
                        }}
                        disabled={deletingId === user.id}
                        className="p-2 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-all duration-200 hover:scale-105 group disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
                        title="Delete user"
                      >
                        <Trash2
                          className={`w-4 h-4 text-red-500 group-hover:text-red-600 ${deletingId === user.id ? "animate-spin" : ""}`}
                        />
                      </button>
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {isLoading && (
        <div className="p-8 text-center text-sm text-muted-foreground">
          Loading users...
        </div>
      )}

      {!isLoading && errorMessage && (
        <div className="p-6 border-t border-border bg-red-50/60 dark:bg-red-900/10 text-red-700 dark:text-red-300 text-sm">
          {errorMessage}
        </div>
      )}

      {!isLoading && !errorMessage && paginatedUsers.length === 0 && filteredUsers.length === 0 && (
        <div className="p-12 text-center">
          <Users className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <p className="text-foreground font-medium mb-1">No users found</p>
          <p className="text-sm text-muted-foreground">
            {searchTerm || selectedRole !== "all" || selectedStatus !== "all"
              ? "Try adjusting your filters"
              : "Add your first user to get started"}
          </p>
        </div>
      )}

      {/* Pagination */}
      {filteredUsers.length > 0 && (
        <div className="flex items-center justify-between px-6 py-4 border-t border-border">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <span>
              Showing {startIndex + 1} to{" "}
              {Math.min(endIndex, filteredUsers.length)} of{" "}
              {filteredUsers.length} users
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => handlePageChange(currentPage - 1)}
              disabled={currentPage === 1}
              className="flex items-center gap-2 px-3 py-2 text-sm border border-input rounded-lg hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
              Previous
            </button>

            <div className="flex items-center gap-1">
              {Array.from({ length: totalPages }, (_, i) => i + 1)
                .filter((page) => {
                  const showPage =
                    page === 1 ||
                    page === totalPages ||
                    (page >= currentPage - 1 && page <= currentPage + 1);
                  return showPage;
                })
                .map((page, index, array) => {
                  const prevPage = array[index - 1];
                  const showEllipsis = prevPage && page - prevPage > 1;

                  return (
                    <div key={page} className="flex items-center">
                      {showEllipsis && (
                        <span className="px-2 py-2 text-sm text-muted-foreground">
                          <MoreHorizontal className="w-4 h-4" />
                        </span>
                      )}
                      <button
                        onClick={() => handlePageChange(page)}
                        className={`px-3 py-2 text-sm rounded-lg transition-colors ${
                          currentPage === page
                            ? "bg-primary text-primary-foreground"
                            : "hover:bg-muted"
                        }`}
                      >
                        {page}
                      </button>
                    </div>
                  );
                })}
            </div>

            <button
              onClick={() => handlePageChange(currentPage + 1)}
              disabled={currentPage === totalPages}
              className="flex items-center gap-2 px-3 py-2 text-sm border border-input rounded-lg hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              Next
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
