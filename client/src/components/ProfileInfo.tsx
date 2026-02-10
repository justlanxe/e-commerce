import { useState, useEffect } from "react";
import {
  MapPin,
  Calendar,
  User,
  Edit3,
  Plus,
  Trash2,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { apiService, type UserAddress, type UserAddressInput } from "../services/api";
import AddressModal from "./AddressModal";

export default function ProfileInfo() {
  const { user } = useAuth();
  const { addToast } = useToast();

  // Address management state
  const [addresses, setAddresses] = useState<UserAddress[]>([]);
  const [loadingAddresses, setLoadingAddresses] = useState(true);
  const [showAddressModal, setShowAddressModal] = useState(false);
  const [editingAddress, setEditingAddress] = useState<UserAddress | null>(null);
  const [deletingAddressId, setDeletingAddressId] = useState<number | null>(null);

  // Fetch addresses on mount
  useEffect(() => {
    const fetchAddresses = async () => {
      try {
        setLoadingAddresses(true);
        const data = await apiService.addresses.getAll();
        setAddresses(data);
      } catch (error) {
        console.error("Error fetching addresses:", error);
        addToast("Failed to load addresses", "error");
      } finally {
        setLoadingAddresses(false);
      }
    };

    fetchAddresses();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchAddresses = async () => {
    try {
      setLoadingAddresses(true);
      const data = await apiService.addresses.getAll();
      setAddresses(data);
    } catch (error) {
      console.error("Error fetching addresses:", error);
      addToast("Failed to load addresses", "error");
    } finally {
      setLoadingAddresses(false);
    }
  };

  const handleAddAddress = () => {
    setEditingAddress(null);
    setShowAddressModal(true);
  };

  const handleEditAddress = (address: UserAddress) => {
    setEditingAddress(address);
    setShowAddressModal(true);
  };

  const handleSaveAddress = async (data: UserAddressInput) => {
    try {
      if (editingAddress) {
        await apiService.addresses.update(editingAddress.id, data);
        addToast("Address updated successfully", "success");
      } else {
        await apiService.addresses.create(data);
        addToast("Address added successfully", "success");
      }
      await fetchAddresses();
    } catch (error) {
      console.error("Error saving address:", error);
      addToast("Failed to save address", "error");
      throw error;
    }
  };

  const handleDeleteAddress = async (id: number) => {
    try {
      await apiService.addresses.delete(id);
      addToast("Address deleted successfully", "success");
      await fetchAddresses();
      setDeletingAddressId(null);
    } catch (error) {
      console.error("Error deleting address:", error);
      addToast("Failed to delete address", "error");
    }
  };

  const getLabelColor = (label: string) => {
    const colors: Record<string, string> = {
      home: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
      work: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400",
      office: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400",
      other: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-400",
    };
    return colors[label] || colors.other;
  };

  return (
    <div className="space-y-8">
      {/* Profile Header */}
      <div className="bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-8">
        <div className="flex flex-col sm:flex-row gap-6">
          <div className="flex-shrink-0">
            <div className="size-24 rounded-full bg-gradient-to-br from-primary to-primary/70 flex items-center justify-center text-primary-foreground text-2xl font-bold">
              {user?.displayName?.charAt(0) || user?.email?.charAt(0) || "U"}
            </div>
          </div>
          <div className="flex-1">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-6">
              <div>
                <h2 className="text-2xl font-bold text-foreground mb-2">
                  {user?.displayName || "User Profile"}
                </h2>
                <p className="text-muted-foreground">
                  Manage your account information and preferences
                </p>
              </div>
              <button className="inline-flex items-center gap-2 h-11 px-6 rounded-full bg-primary text-primary-foreground font-semibold hover:brightness-95 hover:scale-105 transition-all active:scale-95">
                <Edit3 className="w-4 h-4" />
                Edit Profile
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Address Information */}
      <div className="bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-8">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-full bg-primary/10 flex items-center justify-center">
              <MapPin className="w-5 h-5 text-primary" />
            </div>
            <h3 className="text-lg font-semibold text-foreground">
              Saved Addresses
            </h3>
          </div>
          <button
            onClick={handleAddAddress}
            className="inline-flex items-center gap-2 h-10 px-4 rounded-full bg-primary text-primary-foreground font-semibold hover:brightness-95 hover:scale-105 transition-all active:scale-95 text-sm"
          >
            <Plus className="w-4 h-4" />
            Add Address
          </button>
        </div>

        {loadingAddresses ? (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          </div>
        ) : addresses.length === 0 ? (
          <div className="text-center py-12">
            <div className="size-16 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-4">
              <MapPin className="w-8 h-8 text-primary" />
            </div>
            <h4 className="text-lg font-semibold text-foreground mb-2">
              No addresses yet
            </h4>
            <p className="text-muted-foreground mb-6">
              Add your first address to get started
            </p>
            <button
              onClick={handleAddAddress}
              className="inline-flex items-center gap-2 h-11 px-6 rounded-full bg-primary text-primary-foreground font-semibold hover:brightness-95 transition-all"
            >
              <Plus className="w-4 h-4" />
              Add Address
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {addresses.map((address) => (
              <div
                key={address.id}
                className="relative group border border-gray-200 dark:border-gray-700 rounded-xl p-5 hover:border-primary hover:shadow-md transition-all"
              >
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-semibold ${getLabelColor(address.label)}`}
                    >
                      {address.label_display}
                    </span>
                    {address.is_default && (
                      <span className="px-3 py-1 rounded-full text-xs font-semibold bg-primary/10 text-primary">
                        Default
                      </span>
                    )}
                  </div>
                  <div className="flex gap-1">
                    <button
                      onClick={() => handleEditAddress(address)}
                      className="size-8 rounded-full hover:bg-primary/10 flex items-center justify-center transition-colors"
                      title="Edit address"
                    >
                      <Edit3 className="w-4 h-4 text-primary" />
                    </button>
                    <button
                      onClick={() => setDeletingAddressId(address.id)}
                      className="size-8 rounded-full hover:bg-red-50 dark:hover:bg-red-900/10 flex items-center justify-center transition-colors"
                      title="Delete address"
                    >
                      <Trash2 className="w-4 h-4 text-red-500" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <p className="font-semibold text-foreground">
                    {address.recipient_name}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {address.phone}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {address.street_address}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {address.barangay}, {address.city}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {address.province && `${address.province}, `}
                    {address.region} {address.postal_code}
                  </p>
                  {address.notes && (
                    <p className="text-sm text-muted-foreground italic mt-2 pt-2 border-t border-gray-200 dark:border-gray-700">
                      Note: {address.notes}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Account Details */}
      <div className="bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-8">
        <h3 className="text-lg font-semibold text-foreground mb-6">
          Account Details
        </h3>
        <div className="space-y-4">
          <div className="flex items-center gap-4 p-4 rounded-xl bg-muted/50">
            <div className="size-10 rounded-full bg-primary/10 flex items-center justify-center">
              <Calendar className="w-5 h-5 text-primary" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm text-muted-foreground">Member Since</p>
              <p className="font-medium text-foreground">December 2023</p>
            </div>
          </div>
          <div className="flex items-center gap-4 p-4 rounded-xl bg-muted/50">
            <div className="size-10 rounded-full bg-primary/10 flex items-center justify-center">
              <User className="w-5 h-5 text-primary" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm text-muted-foreground">Account Status</p>
              <span className="inline-flex items-center gap-2 font-medium text-green-600">
                <div className="w-2 h-2 rounded-full bg-green-600"></div>
                Active
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Account Statistics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-6 text-center">
          <div className="text-2xl font-bold text-primary mb-1">12</div>
          <div className="text-sm text-muted-foreground">Total Orders</div>
        </div>
        <div className="bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-6 text-center">
          <div className="text-2xl font-bold text-primary mb-1">$1,249</div>
          <div className="text-sm text-muted-foreground">Total Spent</div>
        </div>
        <div className="bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-6 text-center">
          <div className="text-2xl font-bold text-primary mb-1">8</div>
          <div className="text-sm text-muted-foreground">Saved Designs</div>
        </div>
      </div>

      {/* Address Modal */}
      <AddressModal
        isOpen={showAddressModal}
        onClose={() => setShowAddressModal(false)}
        onSave={handleSaveAddress}
        editingAddress={editingAddress}
      />

      {/* Delete Confirmation Modal */}
      {deletingAddressId && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-6 md:p-8 max-w-sm w-full animate-scaleIn">
            <div className="size-12 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center mx-auto mb-4">
              <Trash2 className="w-6 h-6 text-red-500" />
            </div>
            <h3 className="text-xl font-bold text-foreground text-center mb-2">
              Delete Address?
            </h3>
            <p className="text-muted-foreground text-center mb-6">
              Are you sure you want to delete this address? This action cannot
              be undone.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setDeletingAddressId(null)}
                className="flex-1 h-11 rounded-full border border-gray-200 dark:border-gray-800 font-semibold text-foreground hover:bg-muted transition-all"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDeleteAddress(deletingAddressId)}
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
