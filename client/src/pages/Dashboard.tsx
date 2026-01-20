import { useState } from "react";
import { LogOut, Edit3, Download, Trash2, Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";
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
  delivered: "bg-green-100 text-green-800",
  processing: "bg-blue-100 text-blue-800",
  shipped: "bg-yellow-100 text-yellow-800",
};

export default function Dashboard() {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<"profile" | "orders" | "designs">(
    "profile",
  );
  const [deletingDesignId, setDeletingDesignId] = useState<string | null>(null);

  const handleLogout = async () => {
    try {
      await signOut();
      showToast("Logged out successfully", "success");
      navigate("/login");
    } catch (error) {
      showToast("Failed to logout", "error");
    }
  };

  const handleEditDesign = (designId: string) => {
    // In a real app, would load design state into editor
    navigate(`/editor?design=${designId}`);
  };

  const handleDeleteDesign = () => {
    // In a real app, would make API call to delete
    setDeletingDesignId(null);
  };

  return (
    <div className="min-h-screen bg-gray-100">
      {/* Header */}
      <div className="bg-white shadow">
        <div className="max-w-6xl mx-auto px-4 py-8">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">
                Account Dashboard
              </h1>
              <p className="text-gray-600 mt-1">
                Welcome back, {user?.displayName || user?.email || "User"}!
              </p>
            </div>
            <button
              onClick={handleLogout}
              className="flex items-center gap-2 bg-red-600 text-white px-4 py-2 rounded-md hover:bg-red-700 transition-colors"
            >
              <LogOut size={18} />
              Logout
            </button>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-white border-b">
        <div className="max-w-6xl mx-auto px-4">
          <div className="flex gap-8">
            {(["profile", "orders", "designs"] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`py-4 px-2 font-medium border-b-2 transition-colors ${
                  activeTab === tab
                    ? "border-blue-600 text-blue-600"
                    : "border-transparent text-gray-600 hover:text-gray-900"
                }`}
              >
                {tab === "profile" && "Profile"}
                {tab === "orders" && "Order History"}
                {tab === "designs" && "Saved Designs"}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-6xl mx-auto px-4 py-8">
        {/* Profile Tab */}
        {activeTab === "profile" && (
          <div className="bg-white rounded-lg shadow-md p-8">
            <h2 className="text-2xl font-bold text-gray-900 mb-6">
              Profile Information
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              {/* User Info */}
              <div>
                <div className="mb-6">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Full Name
                  </label>
                  <input
                    type="text"
                    value={user?.displayName || "Not provided"}
                    className="w-full px-4 py-2 border border-gray-300 rounded-md bg-gray-50"
                    disabled
                  />
                </div>

                <div className="mb-6">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Email
                  </label>
                  <input
                    type="email"
                    value={user?.email || "Not provided"}
                    className="w-full px-4 py-2 border border-gray-300 rounded-md bg-gray-50"
                    disabled
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Phone
                  </label>
                  <input
                    type="tel"
                    value={user?.phoneNumber || "Not provided"}
                    className="w-full px-4 py-2 border border-gray-300 rounded-md bg-gray-50"
                    disabled
                  />
                </div>
              </div>

              {/* Address Info */}
              <div>
                <div className="mb-6">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Street Address
                  </label>
                  <input
                    type="text"
                    defaultValue="123 Main Street"
                    className="w-full px-4 py-2 border border-gray-300 rounded-md bg-gray-50"
                    disabled
                  />
                </div>

                <div className="grid grid-cols-2 gap-4 mb-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      City
                    </label>
                    <input
                      type="text"
                      defaultValue="New York"
                      className="w-full px-4 py-2 border border-gray-300 rounded-md bg-gray-50"
                      disabled
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      ZIP Code
                    </label>
                    <input
                      type="text"
                      defaultValue="10001"
                      className="w-full px-4 py-2 border border-gray-300 rounded-md bg-gray-50"
                      disabled
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Member Since
                  </label>
                  <input
                    type="text"
                    defaultValue="December 2023"
                    className="w-full px-4 py-2 border border-gray-300 rounded-md bg-gray-50"
                    disabled
                  />
                </div>
              </div>
            </div>

            <div className="mt-8 pt-8 border-t">
              <button className="bg-blue-600 text-white px-6 py-2 rounded-md hover:bg-blue-700 transition-colors">
                Edit Profile
              </button>
            </div>
          </div>
        )}

        {/* Orders Tab */}
        {activeTab === "orders" && (
          <div className="space-y-4">
            <h2 className="text-2xl font-bold text-gray-900 mb-6">
              Order History
            </h2>

            {mockOrders.length === 0 ? (
              <div className="bg-white rounded-lg shadow-md p-8 text-center">
                <p className="text-gray-600">No orders yet</p>
              </div>
            ) : (
              mockOrders.map((order) => (
                <div
                  key={order.id}
                  className="bg-white rounded-lg shadow-md p-6"
                >
                  <div className="grid grid-cols-1 md:grid-cols-5 gap-4 items-center">
                    <div>
                      <p className="text-sm text-gray-600">Order ID</p>
                      <p className="font-semibold text-gray-900">{order.id}</p>
                    </div>

                    <div>
                      <p className="text-sm text-gray-600">Date</p>
                      <p className="font-semibold text-gray-900">
                        {order.date}
                      </p>
                    </div>

                    <div>
                      <p className="text-sm text-gray-600">Items</p>
                      <p className="font-semibold text-gray-900">
                        {order.items}
                      </p>
                    </div>

                    <div>
                      <p className="text-sm text-gray-600">Total</p>
                      <p className="font-semibold text-gray-900">
                        ${order.total.toFixed(2)}
                      </p>
                    </div>

                    <div className="flex items-center justify-between">
                      <span
                        className={`px-3 py-1 rounded-full text-sm font-medium ${
                          statusStyles[order.status]
                        }`}
                      >
                        {order.status.charAt(0).toUpperCase() +
                          order.status.slice(1)}
                      </span>
                      <button className="text-blue-600 hover:text-blue-800 font-medium">
                        View
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Designs Tab */}
        {activeTab === "designs" && (
          <div>
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-bold text-gray-900">
                Saved Designs
              </h2>
              <button
                onClick={() => navigate("/editor")}
                className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 transition-colors"
              >
                <Plus size={18} />
                New Design
              </button>
            </div>

            {mockDesigns.length === 0 ? (
              <div className="bg-white rounded-lg shadow-md p-8 text-center">
                <p className="text-gray-600 mb-4">No saved designs yet</p>
                <button
                  onClick={() => navigate("/editor")}
                  className="bg-blue-600 text-white px-6 py-2 rounded-md hover:bg-blue-700 transition-colors"
                >
                  Create Your First Design
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-6">
                {mockDesigns.map((design) => (
                  <div
                    key={design.id}
                    className="bg-white rounded-lg shadow-md overflow-hidden hover:shadow-lg transition-shadow"
                  >
                    {/* Thumbnail */}
                    <div className="relative aspect-square overflow-hidden bg-gray-200">
                      <img
                        src={design.thumbnail}
                        alt={design.name}
                        className="w-full h-full object-cover"
                      />

                      {/* Action Buttons */}
                      <div className="absolute inset-0 bg-black bg-opacity-0 hover:bg-opacity-40 transition-all duration-200 flex items-center justify-center gap-2 opacity-0 hover:opacity-100">
                        <button
                          onClick={() => handleEditDesign(design.id)}
                          className="p-2 bg-white rounded-full hover:bg-gray-100 transition-colors"
                          title="Edit design"
                        >
                          <Edit3 size={18} className="text-blue-600" />
                        </button>
                        <button
                          className="p-2 bg-white rounded-full hover:bg-gray-100 transition-colors"
                          title="Download design"
                        >
                          <Download size={18} className="text-green-600" />
                        </button>
                        <button
                          onClick={() => setDeletingDesignId(design.id)}
                          className="p-2 bg-white rounded-full hover:bg-gray-100 transition-colors"
                          title="Delete design"
                        >
                          <Trash2 size={18} className="text-red-600" />
                        </button>
                      </div>
                    </div>

                    {/* Design Info */}
                    <div className="p-4">
                      <h3 className="font-semibold text-gray-900 line-clamp-2">
                        {design.name}
                      </h3>
                      <p className="text-xs text-gray-500 mt-2">
                        Modified: {design.modifiedAt}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Delete Confirmation Modal */}
            {deletingDesignId && (
              <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
                <div className="bg-white rounded-lg p-8 max-w-sm">
                  <h3 className="text-xl font-bold text-gray-900 mb-4">
                    Delete Design?
                  </h3>
                  <p className="text-gray-600 mb-6">
                    Are you sure you want to delete this design? This action
                    cannot be undone.
                  </p>
                  <div className="flex gap-4">
                    <button
                      onClick={() => setDeletingDesignId(null)}
                      className="flex-1 px-4 py-2 border border-gray-300 rounded-md hover:bg-gray-50 transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={() => handleDeleteDesign()}
                      className="flex-1 px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 transition-colors"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
