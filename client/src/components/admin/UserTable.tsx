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
  Activity,
  Link2,
  Check,
} from "lucide-react";
import type { User } from "../../types/admin";
import Avatar from "../../components/Avatar";
import AdminSearchFilterBar from "./AdminSearchFilterBar";
import type { FilterRow } from "./AdminSearchFilterBar";
import AdminPagination from "./AdminPagination";
import AdminActionButton from "./AdminActionButton";

interface UserTableProps {
  mode: "customers" | "staffs";
  users: User[];
  isLoading?: boolean;
  errorMessage?: string | null;
  onEdit: (user: User) => void;
  onDelete: (userId: string) => void;
  onView: (user: User) => void;
  onAddUser: () => void;
  onResetPassword?: (user: User) => void;
  canManageUsers?: boolean;
  canAddUsers?: boolean;
  canViewSpendData?: boolean;
  belowStats?: React.ReactNode;
}

const STAFF_ROLES: User["role"][] = ["admin", "super-admin", "warehouse-manager", "warehouse-staff", "graphic-designer"];

export function UserTable({
  mode,
  users,
  isLoading = false,
  errorMessage = null,
  onEdit,
  onDelete,
  onView,
  onAddUser,
  onResetPassword,
  canManageUsers = true,
  canAddUsers = true,
  canViewSpendData = true,
  belowStats,
}: UserTableProps) {
  const isStaffMode = mode === "staffs";

  // Pre-filter users by mode
  const modeUsers = useMemo(
    () =>
      users.filter((u) =>
        isStaffMode ? STAFF_ROLES.includes(u.role) : u.role === "customer",
      ),
    [users, isStaffMode],
  );
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedRole, setSelectedRole] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [staffLoginCopied, setStaffLoginCopied] = useState(false);

  const staffLoginUrl = `${window.location.origin}/admin/login`;

  const handleCopyStaffLogin = async () => {
    try {
      await navigator.clipboard.writeText(staffLoginUrl);
      setStaffLoginCopied(true);
      setTimeout(() => setStaffLoginCopied(false), 2000);
    } catch {
      // Fallback for older browsers
      const textArea = document.createElement("textarea");
      textArea.value = staffLoginUrl;
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand("copy");
      document.body.removeChild(textArea);
      setStaffLoginCopied(true);
      setTimeout(() => setStaffLoginCopied(false), 2000);
    }
  };

  const userStats = useMemo(() => {
    const active = modeUsers.filter((u) => u.status === "active").length;
    const inactive = modeUsers.filter((u) => u.status !== "active").length;

    if (isStaffMode) {
      const totalActions = modeUsers.reduce((sum, u) => sum + (u.totalActions ?? 0), 0);
      const ordersProcessed = modeUsers.reduce((sum, u) => sum + (u.ordersProcessed ?? 0), 0);
      return { total: modeUsers.length, active, inactive, totalActions, ordersProcessed, totalOrders: 0, totalRevenue: 0 };
    }

    const totalOrders = modeUsers.reduce((sum, u) => sum + (u.totalOrders ?? 0), 0);
    const totalRevenue = modeUsers.reduce((sum, u) => sum + (u.totalSpent ?? 0), 0);
    return { total: modeUsers.length, active, inactive, totalActions: 0, ordersProcessed: 0, totalOrders, totalRevenue };
  }, [modeUsers, isStaffMode]);

  const roles = isStaffMode
    ? ["admin", "super-admin", "warehouse-manager", "warehouse-staff", "graphic-designer"]
    : ["customer"];
  const statuses = ["active", "inactive", "suspended"];

  const filteredUsers = modeUsers.filter((user) => {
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
    ...(isStaffMode
      ? [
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
            onChange: (v: string) => { setSelectedRole(v); setCurrentPage(1); },
            resetValue: "all",
          },
        ]
      : []),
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
      case "warehouse-manager":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-full bg-orange-100 text-orange-700 dark:bg-orange-900/20 dark:text-orange-400">
            <Shield className="w-3 h-3" />
            Warehouse Manager
          </span>
        );
      case "warehouse-staff":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900/20 dark:text-amber-400">
            <Shield className="w-3 h-3" />
            Warehouse Staff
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

          {isStaffMode && (
            <button
              type="button"
              onClick={() => void handleCopyStaffLogin()}
              className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3.5 py-2 text-sm font-medium text-foreground hover:bg-muted hover:border-primary/50 transition-all duration-200 group"
              title="Copy staff login URL to clipboard"
            >
              {staffLoginCopied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-500" />
                  <span className="text-emerald-600 dark:text-emerald-400">Copied!</span>
                </>
              ) : (
                <>
                  <Link2 className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors" />
                  <span>Share Staff Login</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Stats Cards */}
      <div className="p-6 border-b border-border/50">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-card p-5 rounded-lg border">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              {isStaffMode ? "Total Staff" : "Total Customers"}
            </p>
            <div className="flex items-center gap-2 mt-2">
              {isStaffMode ? <Shield className="w-4 h-4 text-purple-500" /> : <Users className="w-4 h-4 text-muted-foreground" />}
              <p className={`text-2xl font-bold ${isStaffMode ? "text-purple-600 dark:text-purple-400" : "text-foreground"}`}>{userStats.total}</p>
            </div>
          </div>
          <div className="bg-card p-5 rounded-lg border">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Active</p>
            <div className="flex items-center gap-2 mt-2">
              <UserCheck className="w-4 h-4 text-emerald-500" />
              <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">{userStats.active}</p>
            </div>
          </div>
          {isStaffMode ? (
            <>
              <div className="bg-card p-5 rounded-lg border">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Total Actions</p>
                <div className="flex items-center gap-2 mt-2">
                  <Activity className="w-4 h-4 text-purple-500" />
                  <p className="text-2xl font-bold text-purple-600 dark:text-purple-400">{userStats.totalActions}</p>
                </div>
              </div>
              <div className="bg-card p-5 rounded-lg border">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Orders Processed</p>
                <div className="flex items-center gap-2 mt-2">
                  <ShoppingBag className="w-4 h-4 text-blue-500" />
                  <p className="text-2xl font-bold text-blue-600 dark:text-blue-400">{userStats.ordersProcessed}</p>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="bg-card p-5 rounded-lg border">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Total Orders</p>
                <div className="flex items-center gap-2 mt-2">
                  <ShoppingBag className="w-4 h-4 text-blue-500" />
                  <p className="text-2xl font-bold text-blue-600 dark:text-blue-400">{userStats.totalOrders}</p>
                </div>
              </div>
              <div className="bg-card p-5 rounded-lg border">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Total Revenue</p>
                <div className="flex items-center gap-2 mt-2">
                  <span className="text-sm font-bold text-emerald-500">₱</span>
                  <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">{new Intl.NumberFormat("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(userStats.totalRevenue)}</p>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Below-stats slot (e.g. password reset requests) */}
      {belowStats}

      {/* Filters */}
      <AdminSearchFilterBar
        searchQuery={searchTerm}
        onSearchChange={(v) => { setSearchTerm(v); setCurrentPage(1); }}
        searchPlaceholder="Search users…"
        title={isStaffMode ? "Staff Accounts" : "Customer Accounts"}
        titleIcon={isStaffMode ? <Shield className="w-4 h-4 text-primary" /> : <Users className="w-4 h-4 text-primary" />}
        countLabel={`${filteredUsers.length} ${isStaffMode ? "staff" : "customer"}${filteredUsers.length !== 1 ? "s" : ""}`}
        filters={filterRows}
        trailing={
          canAddUsers && isStaffMode ? (
            <button
              type="button"
              onClick={onAddUser}
              className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              Add User
            </button>
          ) : undefined
        }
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
              {isStaffMode ? (
                <>
                  <th className="text-left p-4 font-medium text-sm text-muted-foreground">
                    Orders Processed
                  </th>
                  <th className="text-left p-4 font-medium text-sm text-muted-foreground">
                    Total Actions
                  </th>
                </>
              ) : (
                <>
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
                </>
              )}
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
                {isStaffMode ? (
                  <>
                    <td className="p-4">
                      <div className="flex items-center gap-1">
                        <ShoppingBag className="w-4 h-4 text-muted-foreground" />
                        <span className="font-medium">{user.ordersProcessed ?? 0}</span>
                      </div>
                    </td>
                    <td className="p-4">
                      <div className="flex items-center gap-1">
                        <Activity className="w-4 h-4 text-muted-foreground" />
                        <span className="font-medium text-purple-600 dark:text-purple-400">{user.totalActions ?? 0}</span>
                      </div>
                    </td>
                  </>
                ) : (
                  <>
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
                  </>
                )}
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
                    {canManageUsers && onResetPassword && isStaffMode ? (
                      <AdminActionButton variant="reset-password" onClick={() => onResetPassword(user)} title="Reset password to default" />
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
