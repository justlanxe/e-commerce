import { useState, useEffect } from "react";
import {
  LogOut,
  Edit3,
  Download,
  Trash2,
  Plus,
  User,
  Package,
  Palette,
  Mail,
  Phone,
  MapPin,
  Calendar,
  ChevronRight,
  ArrowLeft,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

interface Order {
  id: string;
  date: string;
  total: number;
  status: "delivered" | "processing" | "shipped";
  items: number;
}

interface SavedDesign {
  id: string;
  name: string;
  thumbnail: string;
  createdAt: string;
  modifiedAt: string;
}

const mockOrders: Order[] = [
  {
    id: "ORD-001",
    date: "2024-01-15",
    total: 129.99,
    status: "delivered",
    items: 3,
  },
  {
    id: "ORD-002",
    date: "2024-01-08",
    total: 79.99,
    status: "delivered",
    items: 2,
  },
  {
    id: "ORD-003",
    date: "2024-01-03",
    total: 249.5,
    status: "shipped",
    items: 5,
  },
];

const mockDesigns: SavedDesign[] = [
  {
    id: "DESIGN-001",
    name: "Summer Collection Banner",
    thumbnail:
      "https://images.unsplash.com/photo-1561070791-2526d30994b5?w=200&h=200&fit=crop",
    createdAt: "2024-01-10",
    modifiedAt: "2024-01-12",
  },
  {
    id: "DESIGN-002",
    name: "Product Labels",
    thumbnail:
      "https://images.unsplash.com/photo-1552664730-d307ca884978?w=200&h=200&fit=crop",
    createdAt: "2024-01-05",
    modifiedAt: "2024-01-08",
  },
  {
    id: "DESIGN-003",
    name: "Social Media Posts",
    thumbnail:
      "https://images.unsplash.com/photo-1559027615-cd4628902d4a?w=200&h=200&fit=crop",
    createdAt: "2024-01-01",
    modifiedAt: "2024-01-02",
  },
];

const statusStyles = {
  delivered:
    "bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400",
  processing:
    "bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400",
  shipped:
    "bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400",
};

export default function Dashboard() {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const { addToast } = useToast();
  const [activeTab, setActiveTab] = useState<"profile" | "orders" | "designs">(
    "profile",
  );
  const [deletingDesignId, setDeletingDesignId] = useState<string | null>(null);

  // Scroll to top on page load
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const handleLogout = async () => {
    try {
      await signOut();
      addToast("Logged out successfully", "success");
      navigate("/login");
    } catch {
      addToast("Failed to logout", "error");
    }
  };

  const handleEditDesign = (designId: string) => {
    navigate(`/design?design=${designId}`);
  };

  const handleDeleteDesign = () => {
    addToast("Design deleted successfully", "success");
    setDeletingDesignId(null);
  };

  const tabs = [
    { id: "profile" as const, label: "Profile", icon: User },
    { id: "orders" as const, label: "Orders", icon: Package },
    { id: "designs" as const, label: "Designs", icon: Palette },
  ];

  return (
    <div className="relative flex min-h-screen flex-col bg-background">
      <Header />

      <main className="flex-1">
        {/* Hero Section */}
        <div className="bg-gradient-to-br from-primary/10 via-background to-background border-b border-gray-200 dark:border-gray-800">
          <div className="max-w-7xl mx-auto px-4 md:px-10 py-8 md:py-12">
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-muted-foreground hover:text-primary transition-colors mb-6"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Home
            </Link>

            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
              <div className="flex items-center gap-4">
                <div className="size-16 md:size-20 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-2xl md:text-3xl font-bold shadow-lg">
                  {user?.displayName?.charAt(0)?.toUpperCase() ||
                    user?.email?.charAt(0)?.toUpperCase() ||
                    "U"}
                </div>
                <div>
                  <h1 className="text-2xl md:text-3xl font-bold text-foreground">
                    {user?.displayName || "Welcome"}
                  </h1>
                  <p className="text-muted-foreground">
                    {user?.email || "Manage your account"}
                  </p>
                </div>
              </div>

              <button
                onClick={handleLogout}
                className="inline-flex items-center justify-center gap-2 h-11 px-6 rounded-full bg-red-500 hover:bg-red-600 text-white font-semibold transition-all hover:scale-105 active:scale-95"
              >
                <LogOut className="w-4 h-4" />
                Logout
              </button>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="border-b border-gray-200 dark:border-gray-800 bg-card/50 backdrop-blur-sm sticky top-[72px] z-40">
          <div className="max-w-7xl mx-auto px-4 md:px-10">
            <div className="flex gap-1 md:gap-2 overflow-x-auto">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-2 px-4 md:px-6 py-4 font-medium border-b-2 transition-all whitespace-nowrap ${
                    activeTab === tab.id
                      ? "border-primary text-primary"
                      : "border-transparent text-muted-foreground hover:text-foreground hover:border-gray-300 dark:hover:border-gray-700"
                  }`}
                >
                  <tab.icon className="w-4 h-4" />
                  <span className="hidden sm:inline">{tab.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="max-w-7xl mx-auto px-4 md:px-10 py-8 md:py-12">
          {/* Profile Tab */}
          {activeTab === "profile" && (
            <div className="animate-fadeIn space-y-6">
              <div className="bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-6 md:p-8">
                <h2 className="text-xl font-bold text-foreground mb-6">
                  Profile Information
                </h2>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                  {/* Personal Info */}
                  <div className="space-y-5">
                    <div className="flex items-center gap-4 p-4 rounded-xl bg-muted/50">
                      <div className="size-10 rounded-full bg-primary/10 flex items-center justify-center">
                        <User className="w-5 h-5 text-primary" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-muted-foreground">
                          Full Name
                        </p>
                        <p className="font-medium text-foreground truncate">
                          {user?.displayName || "Not provided"}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 p-4 rounded-xl bg-muted/50">
                      <div className="size-10 rounded-full bg-primary/10 flex items-center justify-center">
                        <Mail className="w-5 h-5 text-primary" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-muted-foreground">Email</p>
                        <p className="font-medium text-foreground truncate">
                          {user?.email || "Not provided"}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 p-4 rounded-xl bg-muted/50">
                      <div className="size-10 rounded-full bg-primary/10 flex items-center justify-center">
                        <Phone className="w-5 h-5 text-primary" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-muted-foreground">Phone</p>
                        <p className="font-medium text-foreground truncate">
                          {user?.phoneNumber || "Not provided"}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Address Info */}
                  <div className="space-y-5">
                    <div className="flex items-center gap-4 p-4 rounded-xl bg-muted/50">
                      <div className="size-10 rounded-full bg-primary/10 flex items-center justify-center">
                        <MapPin className="w-5 h-5 text-primary" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-muted-foreground">Address</p>
                        <p className="font-medium text-foreground">
                          123 Main Street, New York, NY 10001
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 p-4 rounded-xl bg-muted/50">
                      <div className="size-10 rounded-full bg-primary/10 flex items-center justify-center">
                        <Calendar className="w-5 h-5 text-primary" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-muted-foreground">
                          Member Since
                        </p>
                        <p className="font-medium text-foreground">
                          December 2023
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-8 pt-6 border-t border-gray-200 dark:border-gray-800">
                  <button className="h-11 px-6 rounded-full bg-primary text-primary-foreground font-semibold hover:brightness-95 hover:scale-105 transition-all active:scale-95">
                    Edit Profile
                  </button>
                </div>
              </div>

              {/* Quick Stats */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-6">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-muted-foreground text-sm">
                      Total Orders
                    </span>
                    <Package className="w-5 h-5 text-primary" />
                  </div>
                  <p className="text-3xl font-bold text-foreground">
                    {mockOrders.length}
                  </p>
                </div>
                <div className="bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-6">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-muted-foreground text-sm">
                      Saved Designs
                    </span>
                    <Palette className="w-5 h-5 text-primary" />
                  </div>
                  <p className="text-3xl font-bold text-foreground">
                    {mockDesigns.length}
                  </p>
                </div>
                <div className="bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-6">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-muted-foreground text-sm">
                      Total Spent
                    </span>
                    <span className="text-primary font-bold">$</span>
                  </div>
                  <p className="text-3xl font-bold text-foreground">
                    {mockOrders
                      .reduce((sum, order) => sum + order.total, 0)
                      .toFixed(2)}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Orders Tab */}
          {activeTab === "orders" && (
            <div className="animate-fadeIn space-y-6">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold text-foreground">
                  Order History
                </h2>
                <span className="text-sm text-muted-foreground">
                  {mockOrders.length} orders
                </span>
              </div>

              {mockOrders.length === 0 ? (
                <div className="bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-12 text-center">
                  <div className="size-16 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-4">
                    <Package className="w-8 h-8 text-primary" />
                  </div>
                  <h3 className="text-lg font-semibold text-foreground mb-2">
                    No orders yet
                  </h3>
                  <p className="text-muted-foreground mb-6">
                    Start shopping to see your orders here.
                  </p>
                  <Link
                    to="/category/all"
                    className="inline-flex h-11 px-6 items-center justify-center rounded-full bg-primary text-primary-foreground font-semibold hover:brightness-95 transition-all"
                  >
                    Browse Products
                  </Link>
                </div>
              ) : (
                <div className="space-y-4">
                  {mockOrders.map((order, idx) => (
                    <div
                      key={order.id}
                      className="bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-6 hover:border-primary hover:shadow-lg transition-all group"
                      style={{
                        animation: `slideInUp 0.4s ease-out ${
                          idx * 0.1
                        }s backwards`,
                      }}
                    >
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div className="flex flex-wrap items-center gap-4 md:gap-8">
                          <div>
                            <p className="text-xs text-muted-foreground uppercase tracking-wider">
                              Order
                            </p>
                            <p className="font-semibold text-foreground">
                              {order.id}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs text-muted-foreground uppercase tracking-wider">
                              Date
                            </p>
                            <p className="font-medium text-foreground">
                              {new Date(order.date).toLocaleDateString(
                                "en-US",
                                {
                                  month: "short",
                                  day: "numeric",
                                  year: "numeric",
                                },
                              )}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs text-muted-foreground uppercase tracking-wider">
                              Items
                            </p>
                            <p className="font-medium text-foreground">
                              {order.items}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs text-muted-foreground uppercase tracking-wider">
                              Total
                            </p>
                            <p className="font-bold text-foreground">
                              ${order.total.toFixed(2)}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-4">
                          <span
                            className={`px-4 py-1.5 rounded-full text-sm font-medium ${
                              statusStyles[order.status]
                            }`}
                          >
                            {order.status.charAt(0).toUpperCase() +
                              order.status.slice(1)}
                          </span>
                          <button className="flex items-center gap-1 text-primary hover:underline font-medium group-hover:gap-2 transition-all">
                            View Details
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Designs Tab */}
          {activeTab === "designs" && (
            <div className="animate-fadeIn space-y-6">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold text-foreground">
                  Saved Designs
                </h2>
                <button
                  onClick={() => navigate("/design")}
                  className="inline-flex items-center gap-2 h-11 px-6 rounded-full bg-primary text-primary-foreground font-semibold hover:brightness-95 hover:scale-105 transition-all active:scale-95"
                >
                  <Plus className="w-4 h-4" />
                  New Design
                </button>
              </div>

              {mockDesigns.length === 0 ? (
                <div className="bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-12 text-center">
                  <div className="size-16 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-4">
                    <Palette className="w-8 h-8 text-primary" />
                  </div>
                  <h3 className="text-lg font-semibold text-foreground mb-2">
                    No designs yet
                  </h3>
                  <p className="text-muted-foreground mb-6">
                    Create your first design to see it here.
                  </p>
                  <button
                    onClick={() => navigate("/design")}
                    className="inline-flex h-11 px-6 items-center justify-center rounded-full bg-primary text-primary-foreground font-semibold hover:brightness-95 transition-all"
                  >
                    Create Design
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                  {mockDesigns.map((design, idx) => (
                    <div
                      key={design.id}
                      className="bg-card border border-gray-200 dark:border-gray-800 rounded-2xl overflow-hidden hover:border-primary hover:shadow-lg transition-all group"
                      style={{
                        animation: `slideInUp 0.4s ease-out ${
                          idx * 0.1
                        }s backwards`,
                      }}
                    >
                      {/* Thumbnail */}
                      <div className="relative aspect-square overflow-hidden bg-muted">
                        <img
                          src={design.thumbnail}
                          alt={design.name}
                          className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                        />

                        {/* Action Buttons Overlay */}
                        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/50 transition-all duration-300 flex items-center justify-center gap-3 opacity-0 group-hover:opacity-100">
                          <button
                            onClick={() => handleEditDesign(design.id)}
                            className="size-10 rounded-full bg-white hover:bg-gray-100 transition-all flex items-center justify-center hover:scale-110"
                            title="Edit design"
                          >
                            <Edit3 className="w-4 h-4 text-primary" />
                          </button>
                          <button
                            className="size-10 rounded-full bg-white hover:bg-gray-100 transition-all flex items-center justify-center hover:scale-110"
                            title="Download design"
                          >
                            <Download className="w-4 h-4 text-green-600" />
                          </button>
                          <button
                            onClick={() => setDeletingDesignId(design.id)}
                            className="size-10 rounded-full bg-white hover:bg-gray-100 transition-all flex items-center justify-center hover:scale-110"
                            title="Delete design"
                          >
                            <Trash2 className="w-4 h-4 text-red-500" />
                          </button>
                        </div>
                      </div>

                      {/* Design Info */}
                      <div className="p-4">
                        <h3 className="font-semibold text-foreground line-clamp-1">
                          {design.name}
                        </h3>
                        <p className="text-xs text-muted-foreground mt-1">
                          Modified:{" "}
                          {new Date(design.modifiedAt).toLocaleDateString(
                            "en-US",
                            {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            },
                          )}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      <Footer />

      {/* Delete Confirmation Modal */}
      {deletingDesignId && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-6 md:p-8 max-w-sm w-full animate-scaleIn">
            <div className="size-12 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center mx-auto mb-4">
              <Trash2 className="w-6 h-6 text-red-500" />
            </div>
            <h3 className="text-xl font-bold text-foreground text-center mb-2">
              Delete Design?
            </h3>
            <p className="text-muted-foreground text-center mb-6">
              Are you sure you want to delete this design? This action cannot be
              undone.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setDeletingDesignId(null)}
                className="flex-1 h-11 rounded-full border border-gray-200 dark:border-gray-800 font-semibold text-foreground hover:bg-muted transition-all"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteDesign}
                className="flex-1 h-11 rounded-full bg-red-500 hover:bg-red-600 text-white font-semibold transition-all"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
