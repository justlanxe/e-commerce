import { useState, useEffect, useRef } from "react";
import {
  MapPin,
  Calendar,
  User,
  Phone,
  Edit3,
  Plus,
  Trash2,
  X,
  Check,
  Camera,
  Mail,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { apiService, type UserAddress, type UserAddressInput, type OrderResponse } from "../services/api";
import { auth } from "../config/firebase";
import { updateProfile, verifyBeforeUpdateEmail } from "firebase/auth";
import AddressModal from "./AddressModal";
import Avatar from "./Avatar";
import {
  formatPhilippinePhoneDisplay,
  isValidPhilippineE164Phone,
  PHONE_PH_DISPLAY_MAX_LENGTH,
  PHONE_PH_ERROR,
  toPhilippineE164Phone,
} from "../lib/phoneValidation";


interface EditProfileData {
  firstName: string;
  lastName: string;
  phone: string;
}

interface ProfileResponse {
  user?: {
    first_name?: string;
    last_name?: string;
    email?: string;
    date_joined?: string;
  };
  email_verified?: boolean;
  phone_number?: string;
  photo_url?: string;
  avatar_url?: string;
}

export default function ProfileInfo() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const userId = user?.uid;

  // Address management state
  const [addresses, setAddresses] = useState<UserAddress[]>([]);
  const [loadingAddresses, setLoadingAddresses] = useState(true);
  const [showAddressModal, setShowAddressModal] = useState(false);
  const [editingAddress, setEditingAddress] = useState<UserAddress | null>(null);
  const [deletingAddressId, setDeletingAddressId] = useState<number | null>(null);

  // Profile edit state
  const [showEditProfileModal, setShowEditProfileModal] = useState(false);
  const [editingProfile, setEditingProfile] = useState<EditProfileData>({
    firstName: "",
    lastName: "",
    phone: "",
  });
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState("");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarUploadProgress, setAvatarUploadProgress] = useState(0);
  const [updatingProfile, setUpdatingProfile] = useState(false);
  const [firstNameError, setFirstNameError] = useState("");
  const [lastNameError, setLastNameError] = useState("");
  const [phoneError, setPhoneError] = useState("");
  const [showEmailChangeForm, setShowEmailChangeForm] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newEmailError, setNewEmailError] = useState("");
  const [sendingEmailChangeVerification, setSendingEmailChangeVerification] = useState(false);

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const newEmailInputRef = useRef<HTMLInputElement>(null);

  // Dynamic account data state
  const [profileData, setProfileData] = useState<ProfileResponse | null>(null);
  const [orders, setOrders] = useState<OrderResponse[]>([]);
  const [savedDesigns, setSavedDesigns] = useState(0);
  const [loadingStats, setLoadingStats] = useState(true);
  const profilePhotoUrl = profileData?.photo_url || profileData?.avatar_url;
  const googleProviderEmail = auth.currentUser?.providerData.find((p) => p.providerId === "google.com")?.email ?? null;
  const currentEmail = googleProviderEmail || user?.email || profileData?.user?.email || "";
  const isEmailVerified = Boolean(user?.emailVerified || profileData?.email_verified);
  const profilePhoneNumber = toPhilippineE164Phone(profileData?.phone_number || "");
  const displayName =
    `${profileData?.user?.first_name || ""} ${profileData?.user?.last_name || ""}`.trim() ||
    user?.displayName ||
    "User Profile";

  // Fetch addresses and stats on mount
  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoadingStats(true);
        setLoadingAddresses(true);

        // Fetch profile data
        const profile = (await apiService.getUserProfile()) as ProfileResponse;
        setProfileData(profile);

        // Fetch orders
        const allOrders = await apiService.getOrders();
        // Filter only completed orders for stats
        const completedOrders = allOrders.filter((order: OrderResponse) =>
          ["delivered", "completed"].includes(order.status?.toLowerCase()),
        );
        setOrders(completedOrders);

        // Fetch saved designs
        try {
          const designsResponse = await apiService.designs.list({ page_size: 100 });
          const countFromResponse =
            typeof designsResponse?.count === "number"
              ? designsResponse.count
              : Array.isArray(designsResponse?.results)
                ? designsResponse.results.length
                : Array.isArray(designsResponse)
                  ? designsResponse.length
                  : 0;
          setSavedDesigns(countFromResponse);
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

    if (userId) {
      fetchData();
    }
  }, [userId, addToast]);

  useEffect(() => {
    if (!showEmailChangeForm) return;

    const timer = window.setTimeout(() => {
      newEmailInputRef.current?.focus();
      newEmailInputRef.current?.select();
    }, 50);

    return () => window.clearTimeout(timer);
  }, [showEmailChangeForm]);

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
    setPhoneError("");

    if (!editingProfile.firstName.trim()) {
      setFirstNameError("First name is required");
      valid = false;
    }
    if (!editingProfile.lastName.trim()) {
      setLastNameError("Last name is required");
      valid = false;
    }

    const normalizedPhone = toPhilippineE164Phone(editingProfile.phone);
    if (!normalizedPhone) {
      setPhoneError("Phone number is required");
      valid = false;
    } else if (!isValidPhilippineE164Phone(normalizedPhone)) {
      setPhoneError(PHONE_PH_ERROR);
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
        phone_number: toPhilippineE164Phone(editingProfile.phone),
      });
      
      // Update Firebase displayName
      const firebaseUser = auth.currentUser;
      if (firebaseUser) {
        const newDisplayName = `${editingProfile.firstName} ${editingProfile.lastName}`.trim();
        await updateProfile(firebaseUser, { displayName: newDisplayName });
      }

      const profile = (await apiService.getUserProfile()) as ProfileResponse;
      setProfileData(profile);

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
      setAvatarUploadProgress(0);
      const preview = URL.createObjectURL(file);
      setAvatarPreview(preview);
    }
  };

  const handleUploadAvatar = async () => {
    if (!avatarFile || !user) return;

    setUploadingAvatar(true);
    setAvatarUploadProgress(0);
    try {
      const uploadResponse = (await apiService.uploadProfileAvatar(
        avatarFile,
        (progress) => setAvatarUploadProgress(progress),
      )) as ProfileResponse;
      const downloadURL = uploadResponse.photo_url || uploadResponse.avatar_url || "";

      // Update Firebase user
      const firebaseUser = auth.currentUser;
      if (firebaseUser && downloadURL) {
        await updateProfile(firebaseUser, { photoURL: downloadURL });
        // Force auth listeners (e.g., header avatar) to receive fresh profile data.
        await firebaseUser.reload();
        await firebaseUser.getIdToken(true);
      }

      // Refresh profile data
      const profile = (await apiService.getUserProfile()) as ProfileResponse;
      setProfileData(profile);

      addToast("Avatar uploaded successfully!", "success");
    } catch (error) {
      console.error("Avatar upload failed:", error);
      const maybeResponse =
        error && typeof error === "object" && "response" in error
          ? (error as { response?: { data?: unknown } }).response
          : undefined;
      const responseData = maybeResponse?.data;
      const backendError =
        responseData &&
        typeof responseData === "object" &&
        "error" in responseData &&
        typeof (responseData as { error?: unknown }).error === "string"
          ? (responseData as { error: string }).error
          : null;

      addToast(backendError || "Failed to upload avatar", "error");
    } finally {
      setUploadingAvatar(false);
      setAvatarUploadProgress(0);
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
  const nextValue = field === "phone" ? toPhilippineE164Phone(value) : value;
  setEditingProfile(prev => ({ ...prev, [field]: nextValue }));
  if (field === "firstName") setFirstNameError("");
  if (field === "lastName") setLastNameError("");
  if (field === "phone") setPhoneError("");
};

const handleEmailInputChange = (value: string) => {
  setNewEmail(value);
  setNewEmailError("");
};

const handleChangeEmailVerification = async () => {
  const normalizedEmail = newEmail.trim().toLowerCase();
  const firebaseUser = auth.currentUser;

  if (!firebaseUser) {
    addToast("Please log in again before changing your email.", "error");
    return;
  }

  if (!normalizedEmail) {
    setNewEmailError("New email is required.");
    return;
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    setNewEmailError("Please enter a valid email address.");
    return;
  }

  if ((currentEmail || "").toLowerCase() === normalizedEmail) {
    setNewEmailError("New email must be different from your current email.");
    return;
  }

  setSendingEmailChangeVerification(true);
  try {
    const availability = await apiService.checkEmailAvailability(normalizedEmail);
    if (!availability.available) {
      const message = availability.message || "This email is already registered.";
      setNewEmailError(message);
      addToast(message, "error");
      return;
    }

    await verifyBeforeUpdateEmail(firebaseUser, normalizedEmail);
    addToast(
      `Verification link sent to ${normalizedEmail}. Please check inbox and spam folder.`,
      "success",
    );
    setShowEmailChangeForm(false);
    setNewEmail("");
    setNewEmailError("");
  } catch (error) {
    const firebaseErrorCode =
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      typeof (error as { code?: unknown }).code === "string"
        ? (error as { code: string }).code
        : "";

    if (firebaseErrorCode === "auth/requires-recent-login") {
      addToast("For security, please log out and log back in before changing your email.", "error");
    } else if (firebaseErrorCode === "auth/email-already-in-use") {
      const message = "This email is already in use.";
      setNewEmailError(message);
      addToast(message, "error");
    } else if (firebaseErrorCode === "auth/invalid-email") {
      const message = "Please enter a valid email address.";
      setNewEmailError(message);
      addToast(message, "error");
    } else {
      setNewEmailError("");
      addToast("Failed to send verification link for email change.", "error");
    }
  } finally {
    setSendingEmailChangeVerification(false);
  }
};

const handleVerifyEmail = async () => {
  try {
    await apiService.verifyEmail();
    addToast("Verification email sent! Please check your inbox.", "success");
  } catch {
    addToast("Failed to send verification email. Please try again.", "error");
  }
};

  return (
    <>

      {/* Profile Header */}
      <div className="space-y-8">
        <div className="bg-card border border-border rounded-2xl p-8">
          <div className="flex flex-col items-center sm:flex-row sm:items-start gap-6">
            <div className="flex-shrink-0">
              <Avatar src={(user?.photoURL || profilePhotoUrl) ?? undefined} name={displayName} size="size-24" className="ring-2 shadow-lg group hover:ring-primary/50" />
            </div>
            <div className="flex-1 flex flex-col items-center sm:items-start">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-6 w-full">
                <div className="space-y-1 text-center sm:text-left">
                  <h2 className="text-2xl font-bold text-foreground mb-1">
                    {displayName}
                  </h2>
                  <p className="text-sm text-muted-foreground flex items-center justify-center sm:justify-start gap-2">
                    <Mail className="w-4 h-4 flex-shrink-0" />
                    {currentEmail || 'No email set'}
                  </p>
                  <p className="text-sm text-muted-foreground flex items-center justify-center sm:justify-start gap-2">
                    <Phone className="w-4 h-4 flex-shrink-0" />
                    {profilePhoneNumber ? formatPhilippinePhoneDisplay(profilePhoneNumber) : "No primary phone set"}
                  </p>
                  <p className="text-sm text-muted-foreground max-w-md">
                    Hey bro! Manage your profile, update your information.
                  </p>
                </div>
                <button 
                  onClick={() => {
                    setEditingProfile({
                      firstName: profileData?.user?.first_name || user?.displayName?.split(" ")[0] || "",
                      lastName:
                        profileData?.user?.last_name ||
                        user?.displayName?.split(" ").slice(1).join(" ") ||
                        "",
                      phone: toPhilippineE164Phone(profileData?.phone_number || ""),
                    });
                    setAvatarFile(null);
                    setAvatarPreview("");
                    setFirstNameError("");
                    setLastNameError("");
                    setPhoneError("");
                    setShowEmailChangeForm(false);
                    setNewEmail(currentEmail);
                    setNewEmailError("");
                    setShowEditProfileModal(true);
                  }}
                  className="inline-flex items-center justify-center gap-2 h-11 w-full sm:w-auto px-6 rounded-full bg-primary text-primary-foreground font-semibold hover:brightness-95 hover:scale-105 transition-all active:scale-95"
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
              <h3 className="text-sm sm:text-lg font-semibold text-foreground whitespace-nowrap">
                Saved Addresses
              </h3>
            </div>
            <button
              onClick={handleAddAddress}
              className="shrink-0 inline-flex items-center gap-1.5 h-9 px-3 sm:h-10 sm:px-4 sm:gap-2 rounded-full bg-primary text-primary-foreground font-semibold hover:brightness-95 hover:scale-105 transition-all active:scale-95 text-xs sm:text-sm"
            >
              <Plus className="w-4 h-4" />
              Add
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
                      <span className="w-2 h-2 rounded-full bg-green-600 inline-block"></span>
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
          <div role="dialog" aria-modal="true" aria-labelledby="edit-profile-title" className="fixed inset-0 !m-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-6 sm:p-8">
            <div className="bg-card border border-border rounded-2xl max-w-sm sm:max-w-md lg:max-w-2xl xl:max-w-4xl w-full max-h-[90vh] overflow-y-auto animate-scaleIn">
              <div className="sticky top-0 z-10 bg-card px-4 sm:px-6 py-5 border-b border-border">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="size-12 rounded-full bg-primary/10 flex items-center justify-center">
                      <User className="w-6 h-6 text-primary" />
                    </div>
                    <h3 id="edit-profile-title" className="text-xl sm:text-2xl font-bold text-foreground">
                      Edit Profile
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
                        className="relative size-28 sm:size-32 lg:size-36 xl:size-40 rounded-full overflow-hidden ring-2 ring-border hover:ring-primary/50 transition-all group cursor-pointer shadow-xl mx-auto" 
                        onClick={() => avatarInputRef.current?.click()}
                      >
                        {avatarPreview ? (
                          <img src={avatarPreview} alt="Preview" className="size-full object-cover" />
                        ) : (
                          <Avatar 
                            src={(user?.photoURL || profilePhotoUrl) ?? undefined}
                            name={displayName || profileData?.user?.first_name || 'U'}
                            size="size-28 sm:size-32 lg:size-36 xl:size-40"
                          />
                        )}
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
                        <div className="w-full max-w-sm space-y-2">
                          <button
                            onClick={handleUploadAvatar}
                            disabled={uploadingAvatar}
                            className="w-full h-12 rounded-xl bg-primary text-primary-foreground font-semibold hover:brightness-95 disabled:opacity-50 transition-all flex items-center justify-center gap-2 px-6"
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
                          {uploadingAvatar ? (
                            <div>
                              <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                                <div
                                  className="h-full bg-primary transition-all duration-200"
                                  style={{ width: `${Math.max(avatarUploadProgress, 8)}%` }}
                                />
                              </div>
                              <p className="mt-1 text-xs text-muted-foreground text-center">
                                Uploading avatar... {avatarUploadProgress}%
                              </p>
                            </div>
                          ) : null}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Form Fields - Side by Side */}
                <div className="px-4 sm:px-8">
                  <div className="grid grid-cols-2 gap-4 max-w-1xl mx-auto">
                    <div>
                      <label className="text-xs sm:text-sm font-semibold text-foreground mb-2 flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-primary" />
                        First Name
                      </label>
                      <input
                        autoFocus
                        type="text"
                        value={editingProfile.firstName}
                        onChange={(e) => handleProfileInputChange("firstName", e.target.value)}
                        className="w-full h-11 sm:h-14 px-3 sm:px-5 py-2 text-sm sm:text-base border border-border rounded-xl bg-background text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-primary focus:border-transparent transition-all shadow-sm"
                        placeholder="First name"
                      />
                      {firstNameError && (
                        <p className="text-sm text-destructive mt-2">{firstNameError}</p>
                      )}
                    </div>

                    <div>
                      <label className="text-xs sm:text-sm font-semibold text-foreground mb-2 flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-primary" />
                        Last Name
                      </label>
                      <input
                        type="text"
                        value={editingProfile.lastName}
                        onChange={(e) => handleProfileInputChange("lastName", e.target.value)}
                        className="w-full h-11 sm:h-14 px-3 sm:px-5 py-2 text-sm sm:text-base border border-border rounded-xl bg-background text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-primary focus:border-transparent transition-all shadow-sm"
                        placeholder="Last name"
                      />
                      {lastNameError && (
                        <p className="text-sm text-destructive mt-2">{lastNameError}</p>
                      )}
                    </div>
                  </div>

                  <div className="mt-6 max-w-1xl mx-auto">
                    <label className="text-xs sm:text-sm font-semibold text-foreground mb-2 flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-primary" />
                      Primary Phone Number
                    </label>
                    <input
                      type="tel"
                      value={formatPhilippinePhoneDisplay(editingProfile.phone)}
                      onChange={(e) => handleProfileInputChange("phone", e.target.value)}
                      className={`w-full h-11 sm:h-14 px-3 sm:px-5 py-2 text-sm sm:text-base border rounded-xl bg-background text-foreground placeholder:text-muted-foreground focus:ring-2 focus:border-transparent transition-all shadow-sm ${
                        phoneError
                          ? "border-red-500 focus:ring-red-500"
                          : "border-border focus:ring-primary"
                      }`}
                      placeholder="+639171234567"
                      inputMode="tel"
                      maxLength={PHONE_PH_DISPLAY_MAX_LENGTH}
                    />
                    {phoneError && (
                      <p className="text-sm text-destructive mt-2">{phoneError}</p>
                    )}
                  </div>
                  
                  {/* Email Display - Full Width Matching Name Fields */}
                  <div className="col-span-full mt-6 pt-6 border-t border-border max-w-1xl">
                    <label className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
                      <Mail className="w-4 h-4 text-primary" />
                      Email
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-5 items-center gap-3 min-h-14">
                      <div className="sm:col-span-4 relative">
                        <input
                          type="email"
                          value={maskEmail(currentEmail)}
                          className="h-full px-5 pr-28 py-3 text-base border border-border rounded-xl bg-background text-foreground focus:ring-2 focus:ring-primary focus:border-transparent transition-all shadow-sm w-full"
                          disabled
                          readOnly
                        />
                        {(isEmailVerified || !!googleProviderEmail) && (
                          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 px-2 py-1 rounded-full bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-200 text-[11px] font-semibold border border-green-200 dark:border-green-800">
                            <Check className="w-3 h-3" />
                            <span className="hidden sm:inline">Verified</span>
                          </span>
                        )}
                      </div>
                      {!googleProviderEmail && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowEmailChangeForm((prev) => {
                              const next = !prev;
                              if (next) {
                                setNewEmail(currentEmail);
                              }
                              setNewEmailError("");
                              return next;
                            });
                          }}
                          className="sm:col-span-1 h-10 text-xs bg-primary text-primary-foreground px-3 py-1 rounded-xl hover:brightness-95 transition-all whitespace-nowrap"
                          title="Change email"
                        >
                          Change
                        </button>
                      )}
                    </div>

                    {showEmailChangeForm && (
                      <div className="mt-4 p-4 rounded-xl border border-border bg-muted/20 space-y-3">
                        <label className="block text-sm font-medium text-foreground">
                          New Email Address
                        </label>
                        <input
                          ref={newEmailInputRef}
                          type="email"
                          value={newEmail}
                          onChange={(e) => handleEmailInputChange(e.target.value)}
                          placeholder="Enter your new email"
                          className={`w-full h-12 px-4 rounded-xl border bg-background text-foreground focus:outline-none focus:ring-2 transition-all ${
                            newEmailError
                              ? "border-red-500 focus:ring-red-500/30"
                              : "border-border focus:ring-primary/40"
                          }`}
                        />
                        {newEmailError && (
                          <p className="text-sm text-red-500">{newEmailError}</p>
                        )}
                        <p className="text-xs text-muted-foreground">
                          We will send a verification link to this new email. Your current email will only change after you verify that link.
                        </p>
                        <div className="flex flex-col sm:flex-row gap-3 sm:justify-end">
                          <button
                            type="button"
                            onClick={() => {
                              setShowEmailChangeForm(false);
                              setNewEmailError("");
                            }}
                            className="h-10 px-4 rounded-lg border border-border text-foreground hover:bg-muted transition-all"
                            disabled={sendingEmailChangeVerification}
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={handleChangeEmailVerification}
                            disabled={sendingEmailChangeVerification}
                            className="h-10 px-4 rounded-lg bg-primary text-primary-foreground hover:brightness-95 disabled:opacity-50 transition-all"
                          >
                            {sendingEmailChangeVerification ? "Sending..." : "Send Verification Link"}
                          </button>
                        </div>
                      </div>
                    )}

                    {!isEmailVerified && !googleProviderEmail && (
                      <div className="mt-3">
                        <button
                          onClick={handleVerifyEmail}
                          className="px-3 py-2 bg-orange-100 dark:bg-orange-900/30 hover:bg-orange-200 dark:hover:bg-orange-800 text-orange-800 dark:text-orange-200 text-xs font-medium rounded-xl border border-orange-200 dark:border-orange-800 inline-flex items-center justify-center h-full shadow-sm hover:shadow-md transition-all cursor-pointer"
                          title="Click to verify your email"
                        >
                          <Mail className="w-3 h-3 mr-1" />
                          Verify Email
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
              
              {/* Modal Footer - Mirrored Buttons */}
              <div className="sticky bottom-0 z-10 bg-card px-6 pb-6 border-t border-border pt-5">
                <div className="flex gap-3 justify-end">
                  <button
                    onClick={() => setShowEditProfileModal(false)}
                    disabled={updatingProfile}
                    className="h-10 px-5 rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted transition-all"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSaveProfile}
                    disabled={updatingProfile}
                    className="h-10 px-5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:brightness-95 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 shadow-sm"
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
          <div className="fixed inset-0 !m-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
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
