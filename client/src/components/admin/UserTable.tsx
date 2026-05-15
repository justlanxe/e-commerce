import { useMemo, useState } from "react";
import {
  Plus,
  Users,
  AlertCircle,
  Shield,
  Ban,
  CheckCircle,
  Calendar,
  ShoppingBag,
  UserCheck,
  Paintbrush,
} from "lucide-react";
import type { User } from "../../types/admin";
import Avatar from "../../components/Avatar";
import AdminSearchFilterBar from "./AdminSearchFilterBar";
import type { FilterRow } from "./AdminSearchFilterBar";
import AdminPagination from "./AdminPagination";
import AdminActionButton from "./AdminActionButton";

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

  const userStats = useMemo(() => {
    const active = users.filter((u) => u.status === "active").length;
    const customers = users.filter((u) => u.role === "customer").length;
    const admins = users.filter((u) => u.role === "admin" || u.role === "super-admin" || u.role === "manager" || u.role === "graphic-designer").length;
    return { active, customers, admins };
  }, [users]);

  const roles = ["customer", "admin", "super-admin", "manager", "graphic-designer"];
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

  const handlePageChange = (page: number) => {
    setCurrentPage(Math.max(1, Math.min(page, totalPages)));
  };

  const filterRows: FilterRow[] = [
    {
      key: "role",
      label: "Role",
      options: [
        { value: "all", label: "All Roles" },
        ...roles.map((r) => ({
          value: r,
          label: r.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" "),
        })),
      ],
      value: selectedRole,
      onChange: (v) => { setSelectedRole(v); setCurrentPage(1); },
      resetValue: "all",
    },
    {
      key: "status",
      label: "Status",
      options: [
        { value: "all", label: "All Statuses" },
        ...statuses.map((s) => ({ value: s, label: s.charAt(0).toUpperCase() + s.slice(1) })),
      ],
      value: selectedStatus,
      onChange: (v) => { setSelectedStatus(v); setCurrentPage(1); },
      resetValue: "all",
    },
    {
      key: "perPage",
      label: "Per Page",
      options: [
        { value: "5", label: "5" },
        { value: "10", label: "10" },
        { value: "25", label: "25" },
        { value: "50", label: "50" },
      ],
      value: String(itemsPerPage),
      onChange: (v) => { setItemsPerPage(Number(v)); setCurrentPage(1); },
      resetValue: "8",
    },
  ];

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
      case "graphic-designer":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-full bg-pink-100 text-pink-700 dark:bg-pink-900/20 dark:text-pink-400">
            <Paintbrush className="w-3 h-3" />
            Graphic Designer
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

      {/* Stats Cards */}
      <div className="p-6 border-b border-border/50">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-card p-5 rounded-lg border">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Total Users</p>
            <div className="flex items-center gap-2 mt-2">
              <Users className="w-4 h-4 text-muted-foreground" />
              <p className="text-2xl font-bold text-foreground">{users.length}</p>
            </div>
          </div>
          <div className="bg-card p-5 rounded-lg border">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Active</p>
            <div className="flex items-center gap-2 mt-2">
              <UserCheck className="w-4 h-4 text-emerald-500" />
              <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">{userStats.active}</p>
            </div>
          </div>
          <div className="bg-card p-5 rounded-lg border">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Customers</p>
            <div className="flex items-center gap-2 mt-2">
              <ShoppingBag className="w-4 h-4 text-blue-500" />
              <p className="text-2xl font-bold text-blue-600 dark:text-blue-400">{userStats.customers}</p>
            </div>
          </div>
          <div className="bg-card p-5 rounded-lg border">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Admins & Managers</p>
            <div className="flex items-center gap-2 mt-2">
              <Shield className="w-4 h-4 text-purple-500" />
              <p className="text-2xl font-bold text-purple-600 dark:text-purple-400">{userStats.admins}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <AdminSearchFilterBar
        searchQuery={searchTerm}
        onSearchChange={(v) => { setSearchTerm(v); setCurrentPage(1); }}
        searchPlaceholder="Search users…"
        title="All Users"
        titleIcon={<Users className="w-4 h-4 text-primary" />}
        countLabel={`${filteredUsers.length} user${filteredUsers.length !== 1 ? "s" : ""}`}
        filters={filterRows}
      />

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
                    <span className="font-medium">
                        {formatCurrency(user.totalSpent)}
                      </span>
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
                    <AdminActionButton variant="view" onClick={() => onView(user)} title="View user" />
                    {canManageUsers ? (
                      <AdminActionButton variant="edit" onClick={() => onEdit(user)} title="Edit user" />
                    ) : null}
                    {canManageUsers ? (
                      <AdminActionButton
                        variant="delete"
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
                        loading={deletingId === user.id}
                        title="Delete user"
                      />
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
      <AdminPagination
        currentPage={currentPage}
        totalPages={totalPages}
        totalItems={filteredUsers.length}
        onPageChange={handlePageChange}
        itemsPerPage={itemsPerPage}
        noun="users"
      />
    </div>
  );
}
