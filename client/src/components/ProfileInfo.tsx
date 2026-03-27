import { useState, useEffect, useRef } from "react";
import {
  MapPin,
  Calendar,
  User,
  Edit3,
  Plus,
  Trash2,
  User as UserIcon,
  X,
  Check,
  Camera,
  Mail,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { apiService, type UserAddress, type UserAddressInput, type OrderResponse } from "../services/api";
import { auth } from "../config/firebase";
import { updateProfile } from "firebase/auth";
import { getStorage, ref, uploadBytes, getDownloadURL } from "firebase/storage";
import AddressModal from "./AddressModal";


interface EditProfileData {
  firstName: string;
  lastName: string;
}

export default function ProfileInfo() {
  const { user } = useAuth();
  const { addToast } = useToast();

  // Address management state
  const [addresses, setAddresses] = useState<UserAddress[]>([]);
  const [loadingAddresses, setLoadingAddresses] = useState(true);
  const [showAddressModal, setShowAddressModal] = useState(false);
  const [editingAddress, setEditingAddress] = useState<UserAddress | null>(null);
  const [deletingAddressId, setDeletingAddressId] = useState<number | null>(null);

  // Profile edit state
  const [showEditProfileModal, setShowEditProfileModal] = useState(false);
  const [editingProfile, setEditingProfile] = useState<EditProfileData>({ firstName: "", lastName: "" });
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState("");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [updatingProfile, setUpdatingProfile] = useState(false);
  const [firstNameError, setFirstNameError] = useState("");
  const [lastNameError, setLastNameError] = useState("");

  const avatarInputRef = useRef<HTMLInputElement>(null);

  // Dynamic account data state
  const [profileData, setProfileData] = useState<any>(null);
  const [orders, setOrders] = useState<OrderResponse[]>([]);
  const [savedDesigns, setSavedDesigns] = useState(0);
  const [loadingStats, setLoadingStats] = useState(true);

  // Fetch addresses and stats on mount
  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoadingStats(true);
        setLoadingAddresses(true);

        // Fetch profile data
        const profile = await apiService.getUserProfile();
        setProfileData(profile);

        // Fetch orders
        const allOrders = await apiService.getOrders();
        // Filter only completed orders for stats
        const completedOrders = allOrders.filter((order: any) => 
          ['delivered', 'completed'].includes(order.status?.toLowerCase())
        );
        setOrders(completedOrders);

        // Fetch saved designs
        try {
          const designs = await apiService.designs.list({ page_size: 100 });
          setSavedDesigns(designs.length || 0);
        } catch (designError) {
          console.warn("Could not fetch designs:", designError);
          setSavedDesigns(0);
        }

        // Fetch addresses
        const addressesData = await apiService.addresses.getAll();
        setAddresses(addressesData);
      } catch (error) {
        console.error("Error fetching profile data:", error);
        addToast("Failed to load profile data", "error");
      } finally {
        setLoadingStats(false);
        setLoadingAddresses(false);
      }
    };

    if (user) {
      fetchData();
    }
  }, [user, addToast]);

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

  const validateProfileForm = (): boolean => {
    let valid = true;
    setFirstNameError("");
    setLastNameError("");

    if (!editingProfile.firstName.trim()) {
      setFirstNameError("First name is required");
      valid = false;
    }
    if (!editingProfile.lastName.trim()) {
      setLastNameError("Last name is required");
      valid = false;
    }
    return valid;
  };

  const handleSaveProfile = async () => {
    if (!validateProfileForm()) return;

    setUpdatingProfile(true);
    try {
      // Update backend
      await apiService.updateUserProfile({
        first_name: editingProfile.firstName,
        last_name: editingProfile.lastName,
      });
      
      // Update Firebase displayName
      const firebaseUser = auth.currentUser;
      if (firebaseUser) {
        const newDisplayName = `${editingProfile.firstName} ${editingProfile.lastName}`.trim();
        await updateProfile(firebaseUser, { displayName: newDisplayName });
        await firebaseUser.getIdToken(true);
      }

      addToast("Profile updated successfully!", "success");
      setShowEditProfileModal(false);
    } catch (error) {
      console.error("Error updating profile:", error);
      addToast("Failed to update profile. Please try again.", "error");
    } finally {
      setUpdatingProfile(false);
    }
  };

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        addToast("Image must be less than 5MB", "error");
        return;
      }
      if (!file.type.startsWith("image/")) {
        addToast("Please select a valid image file", "error");
        return;
      }
      setAvatarFile(file);
      const preview = URL.createObjectURL(file);
      setAvatarPreview(preview);
    }
  };

  const handleUploadAvatar = async () => {
    if (!avatarFile || !user) return;

    setUploadingAvatar(true);
    try {
      const storage = getStorage();
      const fileExt = avatarFile.name.split('.').pop()?.toLowerCase() || 'jpg';
      const storagePath = `avatars/${user.uid}.${fileExt}`;
      const storageRef = ref(storage, storagePath);
      await uploadBytes(storageRef, avatarFile);
      const downloadURL = await getDownloadURL(storageRef);

      // Update Firebase user
      const firebaseUser = auth.currentUser;
      if (firebaseUser) {
        await updateProfile(firebaseUser, { photoURL: downloadURL });
        await firebaseUser.getIdToken(true);
      }

      // Update backend profile
      await apiService.updateUserProfile({ avatar_url: downloadURL } as any);

      // Refresh profile data
      const profile = await apiService.getUserProfile();
      setProfileData(profile);

      addToast("Avatar uploaded successfully!", "success");
    } catch (error) {
      console.error("Avatar upload failed:", error);
      addToast("Failed to upload avatar", "error");
    } finally {
      setUploadingAvatar(false);
      setAvatarFile(null);
      setAvatarPreview("");
    }
  };

const maskEmail = (email: string) => {
  if (!email) return '';
  const [local, domain] = email.split('@');
  if (local.length <= 2) return email;
  const masked = local[0] + '*'.repeat(local.length - 2) + local.slice(-1);
  return `${masked}@${domain}`;
};

const handleProfileInputChange = (field: keyof EditProfileData, value: string) => {
  setEditingProfile(prev => ({ ...prev, [field]: value }));
  if (field === "firstName") setFirstNameError("");
  if (field === "lastName") setLastNameError("");
};

  return (
    <>
      {/* Profile Header */}
      <div className="space-y-8">
        <div className="bg-card border border-border rounded-2xl p-8">
          <div className="flex flex-col sm:flex-row gap-6">
            <div className="flex-shrink-0">
              <div className="relative size-24 rounded-full overflow-hidden bg-gradient-to-br from-primary to-primary/70 group hover:from-primary/90 hover:to-primary">
                {user?.photoURL || profileData?.avatar_url ? (
                  <img
                    src={user?.photoURL || profileData?.avatar_url}
                    alt="Profile avatar"
                    className="size-full object-cover opacity-0 group-hover:opacity-100 transition-opacity"
                    onError={(e) => {
                      (e.target as HTMLImageElement).style.display = 'none';
                    }}
                  />
                ) : null}
                <div className="absolute inset-0 flex items-center justify-center text-primary-foreground text-2xl font-bold bg-gradient-to-br from-primary/50 to-primary/30 backdrop-blur-sm opacity-100 group-hover:opacity-0 transition-all duration-300">
                  {user?.displayName?.charAt(0)?.toUpperCase() || user?.email?.charAt(0)?.toUpperCase() || "U"}
                </div>
              </div>
            </div>
            <div className="flex-1">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-6">
                <div>
                  <h2 className="text-2xl font-bold text-foreground mb-2">
                    {user?.displayName || "User Profile"}
                  </h2>
                  <p className="text-sm text-muted-foreground flex items-center gap-2 mb-2">
                    <Mail className="w-4 h-4 flex-shrink-0" />
                    {profileData?.user?.email || user?.email || 'No email set'}
                  </p>
                </div>
                <button 
                  onClick={() => {
                    const displayName = user?.displayName || "";
                    const names = displayName.split(" ");
                    setEditingProfile({
                      firstName: names[0] || "",
                      lastName: names.slice(1).join(" ") || ""
                    });
                    setAvatarFile(null);
                    setAvatarPreview("");
                    setFirstNameError("");
                    setLastNameError("");
                    setShowEditProfileModal(true);
                  }}
                  className="inline-flex items-center gap-2 h-11 px-6 rounded-full bg-primary text-primary-foreground font-semibold hover:brightness-95 hover:scale-105 transition-all active:scale-95"
                >
                  <Edit3 className="w-4 h-4" />
                  Edit Profile
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Address Information */}
        <div className="bg-card border border-border rounded-2xl p-8">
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
        <div className="bg-card border border-border rounded-2xl p-8">
          <h3 className="text-lg font-semibold text-foreground mb-6">
            Account Details
          </h3>
          <div className="space-y-4">
            {loadingStats ? (
              <div className="flex items-center justify-center py-12">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-4 p-4 rounded-xl bg-muted/50">
                  <div className="size-10 rounded-full bg-primary/10 flex items-center justify-center">
                    <Calendar className="w-5 h-5 text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-muted-foreground">Member Since</p>
                    <p className="font-medium text-foreground">
                      {profileData?.user?.date_joined ? new Date(profileData.user.date_joined).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : 'Joined recently'}
                    </p>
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
              </>
            )}
          </div>
        </div>

        {/* Account Statistics */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {loadingStats ? (
            <div className="col-span-full flex items-center justify-center py-12">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            </div>
          ) : (
            <>
              <div className="bg-card border border-border rounded-2xl p-6 text-center">
                <div className="text-2xl font-bold text-primary mb-1">{orders.length}</div>
                <div className="text-sm text-muted-foreground">Total Orders</div>
              </div>
              <div className="bg-card border border-border rounded-2xl p-6 text-center">
                <div className="text-2xl font-bold text-primary mb-1">
                  ₱{orders.reduce((sum: number, order: OrderResponse) => sum + (order.total || 0), 0).toLocaleString()}
                </div>
                <div className="text-sm text-muted-foreground">Total Spent</div>
              </div>
              <div className="bg-card border border-border rounded-2xl p-6 text-center">
                <div className="text-2xl font-bold text-primary mb-1">{savedDesigns}</div>
                <div className="text-sm text-muted-foreground">Saved Designs</div>
              </div>
            </>
          )}
        </div>

        {/* Edit Profile Modal */}
        {showEditProfileModal && (
          <div role="dialog" aria-modal="true" aria-labelledby="edit-profile-title" className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-6 sm:p-8">
            <div className="bg-card border border-border rounded-2xl max-w-sm sm:max-w-md lg:max-w-2xl xl:max-w-4xl w-full max-h-[90vh] overflow-y-auto animate-scaleIn">
              <div className="px-4 sm:px-6 py-6 sm:py-8 border-b border-border">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="size-12 rounded-full bg-primary/10 flex items-center justify-center">
                      <UserIcon className="w-6 h-6 text-primary" />
                    </div>
                    <h3 id="edit-profile-title" className="text-xl sm:text-2xl font-bold text-foreground">
                      Edit Profile Information
                    </h3>
                  </div>
                  <button
                    onClick={() => setShowEditProfileModal(false)}
                    aria-label="Close edit profile modal"
                    className="size-12 rounded-full hover:bg-muted flex items-center justify-center transition-colors hover:scale-105"
                  >
                    <X className="w-6 h-6" />
                  </button>
                </div>
              </div>
              
              {/* Triangle Layout */}
              <div className="max-h-[60vh] overflow-y-auto space-y-6 px-4 sm:px-6 pb-6 -mt-2">
                {/* Centered Avatar - Top */}
                <div className="flex justify-center">
                  <div className="flex flex-col items-center gap-4 mt-5 max-w-sm">
                    <div className="space-y-3">
                      <div 
                        className="relative size-28 sm:size-32 lg:size-36 xl:size-40 rounded-full overflow-hidden bg-gradient-to-br from-primary/20 to-primary/30 ring-2 ring-border hover:ring-primary/50 transition-all group cursor-pointer shadow-xl mx-auto" 
                        onClick={() => avatarInputRef.current?.click()}
                      >
                        {avatarPreview ? (
                          <img src={avatarPreview} alt="Preview" className="size-full object-cover" />
                        ) : user?.photoURL || profileData?.avatar_url ? (
                          <img 
                            src={user?.photoURL || profileData?.avatar_url} 
                            alt="Avatar" 
                            className="size-full object-cover" 
                            onError={(e) => {
                              (e.target as HTMLImageElement).style.display = 'none';
                            }} 
                          />
                        ) : null}
                        <div className="absolute inset-0 flex items-center justify-center text-primary-foreground text-3xl lg:text-4xl xl:text-5xl font-bold bg-primary/30 opacity-100 group-hover:opacity-0 transition-all duration-300 z-10">
                          {user?.displayName?.charAt(0)?.toUpperCase() || user?.email?.charAt(0)?.toUpperCase() || "U"}
                        </div>
                        <div className="absolute inset-0 bg-gradient-to-br from-primary/0 to-primary/20 opacity-0 group-hover:opacity-100 transition-all flex items-center justify-center z-20">
                          <Camera className="w-12 h-12 xl:w-16 xl:h-16 text-primary-foreground opacity-80" />
                        </div>
                      </div>
                      <input
                        ref={avatarInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleAvatarChange}
                        className="hidden"
                      />
                      {avatarFile && (
                        <button
                          onClick={handleUploadAvatar}
                          disabled={uploadingAvatar}
                          className="w-full max-w-sm h-12 rounded-xl bg-primary text-primary-foreground font-semibold hover:brightness-95 disabled:opacity-50 transition-all flex items-center justify-center gap-2 px-6"
                        >
                          {uploadingAvatar ? (
                            <>
                              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                              Uploading...
                            </>
                          ) : (
                            "Upload Avatar"
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Form Fields - Side by Side */}
                <div className="px-4 sm:px-8">
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 max-w-1xl mx-auto">
                    <div>
                      <label className="block text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
                        <UserIcon className="w-4 h-4 text-primary" />
                        First Name
                      </label>
                      <input
                        autoFocus
                        type="text"
                        value={editingProfile.firstName}
                        onChange={(e) => handleProfileInputChange("firstName", e.target.value)}
                        className="w-full h-14 px-5 py-3 text-base border border-border rounded-xl bg-background text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-primary focus:border-transparent transition-all shadow-sm"
                        placeholder="Enter first name"
                      />
                      {firstNameError && (
                        <p className="text-sm text-destructive mt-2">{firstNameError}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
                        <UserIcon className="w-4 h-4 text-primary" />
                        Last Name
                      </label>
                      <input
                        type="text"
                        value={editingProfile.lastName}
                        onChange={(e) => handleProfileInputChange("lastName", e.target.value)}
                        className="w-full h-14 px-5 py-3 text-base border border-border rounded-xl bg-background text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-primary focus:border-transparent transition-all shadow-sm"
                        placeholder="Enter last name"
                      />
                      {lastNameError && (
                        <p className="text-sm text-destructive mt-2">{lastNameError}</p>
                      )}
                    </div>
                  </div>
                  
                  {/* Email Display - Full Width Matching Name Fields */}
                  <div className="col-span-full mt-6 pt-6 border-t border-border max-w-1xl">
                    <label className="block text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
                      <Mail className="w-4 h-4 text-primary" />
                      Email
                    </label>
                    <div className="grid grid-cols-5 items-center gap-3 h-14">
                      <div className="col-span-4 relative">
                        <input
                          type="email"
                          value={maskEmail(user?.email || profileData?.user?.email || '')}
                          className="h-full px-5 py-3 text-base border border-border rounded-xl bg-background text-foreground focus:ring-2 focus:ring-primary focus:border-transparent transition-all shadow-sm w-full"
                          disabled
                          readOnly
                        />
                        <button
                          type="button"
                          onClick={() => window.open('https://kst-merchandising.com/login?forgot=true', '_blank')}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-xs bg-primary text-primary-foreground px-3 py-1 rounded-full hover:brightness-95 transition-all whitespace-nowrap"
                          title="Reset Password"
                        >
                          Change
                        </button>
                      </div>
                      {(user?.emailVerified || profileData?.user?.email_verified) ? (
                        <div className="col-span-1 px-3 py-2 bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-200 text-xs font-medium rounded-xl border border-green-200 dark:border-green-800 flex items-center justify-center h-full shadow-sm">
                          <Check className="w-3 h-3 mr-1" />
                          Verified
                        </div>
                      ) : (
                        <div className="col-span-1 px-3 py-2 bg-orange-100 dark:bg-orange-900/30 text-orange-800 dark:text-orange-200 text-xs font-medium rounded-xl border border-orange-200 dark:border-orange-800 flex items-center justify-center h-full shadow-sm">
                          <X className="w-3 h-3 mr-1" />
                          Unverified
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
              
              {/* Modal Footer - Mirrored Buttons */}
              <div className="px-6 pb-8 border-t border-border mt-10 pt-6">
                <div className="flex gap-4 justify-center max-w-md mt-10 mx-auto">
                  <button
                    onClick={() => setShowEditProfileModal(false)}
                    disabled={updatingProfile}
                    className="flex-1 h-14 rounded-xl border border-border font-semibold text-foreground hover:bg-muted transition-all shadow-sm px-8 -my-10"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSaveProfile}
                    disabled={updatingProfile}
                    className="flex-1 h-14 rounded-xl bg-primary text-primary-foreground font-semibold hover:brightness-95 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 px-8 shadow-lg -my-10"
                  >
                    {updatingProfile ? (
                      <>
                        <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
                        Saving...
                      </>
                    ) : (
                      <>
                        <Check className="w-5 h-5" />
                        Save Changes
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}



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
            <div className="bg-card border border-border rounded-2xl p-6 md:p-8 max-w-sm w-full animate-scaleIn">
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
                  className="flex-1 h-11 rounded-full border border-border font-semibold text-foreground hover:bg-muted transition-all"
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
    </>
  );
}

