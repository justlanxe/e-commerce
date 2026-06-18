import { useState, useEffect, useRef } from "react";
import {
  MapPin,
  User,
  Phone,
  Edit3,
  Plus,
  Trash2,
  X,
  Check,
  Camera,
  Mail,
  Upload,
  AlertCircle,
} from "lucide-react";
import { MapContainer, TileLayer, Marker, Popup } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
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
  const [originalProfile, setOriginalProfile] = useState<EditProfileData>({ firstName: "", lastName: "", phone: "" });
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
  const googleProviderEmail = auth?.currentUser?.providerData.find((p) => p.providerId === "google.com")?.email ?? null;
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

  // Prevent body scroll when modal is open
  useEffect(() => {
    if (showEditProfileModal) {
      // Store current scroll position
      const scrollY = window.scrollY;
      document.body.style.overflow = 'hidden';
      document.body.style.position = 'fixed';
      document.body.style.top = `-${scrollY}px`;
      document.body.style.width = '100%';

      return () => {
        // Restore scroll position
        document.body.style.overflow = '';
        document.body.style.position = '';
        document.body.style.top = '';
        document.body.style.width = '';
        window.scrollTo(0, scrollY);
      };
    }
  }, [showEditProfileModal]);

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
      
      // Update Firebase displayName and force auth context refresh
      const firebaseUser = auth?.currentUser;
      if (firebaseUser) {
        const newDisplayName = `${editingProfile.firstName} ${editingProfile.lastName}`.trim();
        await updateProfile(firebaseUser, { displayName: newDisplayName });
        await firebaseUser.reload();
        await firebaseUser.getIdToken(true);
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
      const firebaseUser = auth?.currentUser;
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
  const firebaseUser = auth?.currentUser;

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
        <div className="bg-card border border-border rounded-2xl p-4 sm:p-6">
          <div className="flex items-center gap-4">
            <div className="flex-shrink-0">
              <Avatar src={(user?.photoURL || profilePhotoUrl) ?? undefined} name={displayName} size="size-14 sm:size-20" className="ring-2 shadow-md" />
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="text-lg sm:text-2xl font-bold text-foreground leading-tight truncate">
                {displayName}
              </h2>
              <p className="text-xs sm:text-sm text-muted-foreground flex items-center gap-1.5 mt-0.5 truncate">
                <Mail className="w-3.5 h-3.5 flex-shrink-0" />
                {currentEmail || 'No email set'}
              </p>
              {profilePhoneNumber && (
                <p className="text-xs sm:text-sm text-muted-foreground flex items-center gap-1.5 mt-0.5">
                  <Phone className="w-3.5 h-3.5 flex-shrink-0" />
                  {formatPhilippinePhoneDisplay(profilePhoneNumber)}
                </p>
              )}
            </div>
            <button
              onClick={() => {
                const initialProfile = {
                  firstName: profileData?.user?.first_name || user?.displayName?.split(" ")[0] || "",
                  lastName: profileData?.user?.last_name || user?.displayName?.split(" ").slice(1).join(" ") || "",
                  phone: toPhilippineE164Phone(profileData?.phone_number || ""),
                };
                setEditingProfile(initialProfile);
                setOriginalProfile(initialProfile);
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
              className="flex-shrink-0 size-9 sm:h-10 sm:w-auto sm:px-4 rounded-full bg-primary/10 hover:bg-primary/20 flex items-center justify-center transition-colors gap-2"
              title="Edit Profile"
            >
              <Edit3 className="w-4 h-4 text-primary" />
              <span className="hidden sm:inline text-sm font-semibold text-primary">Manage Profile</span>
            </button>
          </div>
        </div>

        {/* Account Statistics */}
        <div className="grid grid-cols-3 gap-3 sm:gap-4">
          {loadingStats ? (
            <div className="col-span-full flex items-center justify-center py-12">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            </div>
          ) : (
            <>
              <div className="bg-card border border-border rounded-2xl p-3 sm:p-6 text-center">
                <div className="text-lg sm:text-2xl font-bold text-primary mb-0.5">{orders.length}</div>
                <div className="text-[11px] sm:text-sm text-muted-foreground">Total Orders</div>
              </div>
              <div className="bg-card border border-border rounded-2xl p-3 sm:p-6 text-center">
                <div className="text-lg sm:text-2xl font-bold text-primary mb-0.5 truncate">
                  ₱{orders.reduce((sum: number, order: OrderResponse) => sum + (order.total || 0), 0).toLocaleString()}
                </div>
                <div className="text-[11px] sm:text-sm text-muted-foreground">Total Spent</div>
              </div>
              <div className="bg-card border border-border rounded-2xl p-3 sm:p-6 text-center">
                <div className="text-lg sm:text-2xl font-bold text-primary mb-0.5">{savedDesigns}</div>
                <div className="text-[11px] sm:text-sm text-muted-foreground">Saved Designs</div>
              </div>
            </>
          )}
        </div>

        {/* Address Information */}
        <div className="bg-card border border-border rounded-2xl p-4 sm:p-8">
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
              className="shrink-0 inline-flex items-center gap-1.5 size-9 sm:h-10 sm:w-auto sm:px-4 sm:gap-2 rounded-full bg-primary text-primary-foreground font-semibold hover:brightness-95 hover:scale-105 transition-all active:scale-95 justify-center text-xs sm:text-sm"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Add</span>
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
                  className="relative group border border-gray-200 dark:border-gray-700 rounded-xl p-3 sm:p-5 hover:border-primary hover:shadow-md transition-all"
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${getLabelColor(address.label)}`}>
                        {address.label_display}
                      </span>
                      {address.is_default && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-primary/10 text-primary">
                          Default
                        </span>
                      )}
                    </div>
                    <div className="flex gap-0.5 flex-shrink-0">
                      <button
                        onClick={() => handleEditAddress(address)}
                        className="size-7 rounded-full hover:bg-primary/10 flex items-center justify-center transition-colors"
                        title="Edit address"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-primary" />
                      </button>
                      <button
                        onClick={() => setDeletingAddressId(address.id)}
                        className="size-7 rounded-full hover:bg-red-50 dark:hover:bg-red-900/10 flex items-center justify-center transition-colors"
                        title="Delete address"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-red-500" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-foreground leading-snug">
                      {address.recipient_name}
                    </p>
                    <p className="text-xs text-muted-foreground leading-relaxed">{address.street_address}</p>
                    <p className="text-xs text-muted-foreground">{address.barangay}, {address.city}</p>
                    <p className="text-xs text-muted-foreground">
                      {address.province && `${address.province}, `}{address.region}
                    </p>
                  </div>
                  {/* Mobile map preview */}
                  {address.latitude && address.longitude && !showAddressModal && (
                    <div className="lg:hidden mt-2 rounded-lg overflow-hidden border border-gray-200 dark:border-gray-700" style={{ height: 100, zIndex: 0 }}>
                      <MapContainer
                        center={[Number(address.latitude), Number(address.longitude)]}
                        zoom={15}
                        style={{ height: "100%", width: "100%", zIndex: 0 }}
                        zoomControl={false}
                        scrollWheelZoom={false}
                        dragging={false}
                      >
                        <TileLayer
                          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                        />
                        <Marker
                          position={[Number(address.latitude), Number(address.longitude)]}
                          icon={L.divIcon({
                            className: "",
                            html: `
                              <style>
                                @keyframes ping {
                                  75%, 100% {
                                    transform: scale(2);
                                    opacity: 0;
                                  }
                                }
                                .pulse-ring {
                                  animation: ping 1s cubic-bezier(0, 0, 0.2, 1) infinite;
                                }
                              </style>
                              <div style="position: relative; width: 20px; height: 20px; display: flex; align-items: center; justify-content: center;">
                                <div class="pulse-ring" style="position: absolute; width: 20px; height: 20px; background: rgba(239, 68, 68, 0.3); border-radius: 50%;"></div>
                                <div style="width: 20px; height: 20px; background: #ef4444; border: 3px solid white; border-radius: 50%; box-shadow: 0 2px 8px rgba(0,0,0,0.4); position: relative; z-index: 1;"></div>
                              </div>
                            `,
                            iconSize: [20, 20],
                            iconAnchor: [10, 10],
                          })}
                        >
                          <Popup>{address.street_address}</Popup>
                        </Marker>
                      </MapContainer>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Member Since & Account Status */}
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-card border border-border rounded-2xl p-4 flex items-center gap-3">
            <div className="size-9 rounded-full bg-muted flex items-center justify-center flex-shrink-0">
              <User className="w-4 h-4 text-foreground" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Member Since</p>
              <p className="text-sm font-bold text-foreground truncate">
                {profileData?.user?.date_joined
                  ? new Date(profileData.user.date_joined).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })
                  : "—"}
              </p>
            </div>
          </div>
          <div className="bg-card border border-border rounded-2xl p-4 flex items-center gap-3">
            <div className="size-9 rounded-full bg-muted flex items-center justify-center flex-shrink-0">
              <User className="w-4 h-4 text-foreground" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Account Status</p>
              <p className="text-sm font-bold text-green-500 flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-green-500 inline-block" />
                Active
              </p>
            </div>
          </div>
        </div>

        {/* Edit Profile Modal */}
        {showEditProfileModal && (
          <div role="dialog" aria-modal="true" aria-labelledby="edit-profile-title" className="fixed inset-0 !m-0 bg-black/60 backdrop-blur-md flex items-center justify-center z-50 p-4 sm:p-6 lg:p-8">
            <div className="bg-gradient-to-br from-card to-card/95 border border-border/50 shadow-2xl rounded-3xl max-w-sm sm:max-w-2xl lg:max-w-5xl xl:max-w-6xl w-full max-h-[95vh] overflow-hidden animate-scaleIn">
              {/* Header */}
              <div className="sticky top-0 z-20 bg-gradient-to-r from-card via-card/95 to-card border-b border-border/50 px-6 sm:px-8 py-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="size-14 rounded-2xl bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center shadow-lg ring-2 ring-primary/20">
                      <User className="w-7 h-7 text-primary" />
                    </div>
                    <div>
                      <h3 id="edit-profile-title" className="text-2xl sm:text-3xl font-bold bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
                        Manage Profile
                      </h3>
                      <p className="text-sm text-muted-foreground mt-1">Update your personal information</p>
                    </div>
                  </div>
                  <button
                    onClick={() => setShowEditProfileModal(false)}
                    aria-label="Close edit profile modal"
                    className="size-12 rounded-2xl hover:bg-muted/50 flex items-center justify-center transition-all hover:scale-110 hover:rotate-90 duration-300"
                  >
                    <X className="w-6 h-6" />
                  </button>
                </div>
              </div>
              
              {/* Content - Two Column Layout on Desktop */}
              <div className="overflow-y-auto max-h-[calc(95vh-140px)]">
                <div className="flex flex-col lg:flex-row gap-0 lg:gap-8 pb-6">
                  {/* Left Column - Avatar Section */}
                  <div className="lg:w-1/3 p-6 sm:p-8 bg-gradient-to-b from-muted/30 to-muted/10 lg:border-r border-border/50">
                    <div className="flex flex-col items-center gap-6">
                      {/* Avatar */}
                      <div className="relative group">
                        <div 
                          className="relative size-36 sm:size-40 lg:size-48 rounded-3xl overflow-hidden ring-4 ring-border/50 hover:ring-primary/50 transition-all duration-300 cursor-pointer shadow-2xl"
                          onClick={() => avatarInputRef.current?.click()}
                        >
                          {avatarPreview ? (
                            <img src={avatarPreview} alt="Preview" className="size-full object-cover" />
                          ) : (
                            <Avatar 
                              src={(user?.photoURL || profilePhotoUrl) ?? undefined}
                              name={displayName || profileData?.user?.first_name || 'U'}
                              size="size-36 sm:size-40 lg:size-48"
                            />
                          )}
                          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-transparent opacity-100 sm:opacity-0 group-hover:opacity-100 transition-all duration-300 flex items-center justify-center z-20">
                            <Camera className="w-8 h-8 text-white drop-shadow-lg" />
                          </div>
                        </div>
                        <input
                          ref={avatarInputRef}
                          type="file"
                          accept="image/*"
                          onChange={handleAvatarChange}
                          className="hidden"
                        />
                      </div>

                      {/* Avatar Upload Button */}
                      {avatarFile && (
                        <div className="w-full max-w-xs space-y-3">
                          <button
                            onClick={handleUploadAvatar}
                            disabled={uploadingAvatar}
                            className="w-full h-12 rounded-2xl bg-gradient-to-r from-primary to-primary/90 text-primary-foreground font-semibold hover:brightness-110 disabled:opacity-50 transition-all flex items-center justify-center gap-2 px-6 shadow-lg"
                          >
                            {uploadingAvatar ? (
                              <>
                                <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
                                Uploading...
                              </>
                            ) : (
                              <>
                                <Upload className="w-5 h-5" />
                                Upload Avatar
                              </>
                            )}
                          </button>
                          {uploadingAvatar && (
                            <div className="space-y-2">
                              <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                                <div
                                  className="h-full bg-gradient-to-r from-primary to-primary/80 transition-all duration-300"
                                  style={{ width: `${Math.max(avatarUploadProgress, 8)}%` }}
                                />
                              </div>
                              <p className="text-xs text-muted-foreground text-center">
                                Uploading avatar... {avatarUploadProgress}%
                              </p>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Profile Summary Card */}
                      <div className="w-full max-w-xs bg-card/50 backdrop-blur-sm rounded-2xl p-5 border border-border/50 shadow-lg">
                        <div className="space-y-4">
                          <div className="flex items-center gap-3">
                            <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center">
                              <User className="w-5 h-5 text-primary" />
                            </div>
                            <div>
                              <p className="text-xs text-muted-foreground">Display Name</p>
                              <p className="text-sm font-semibold text-foreground">{displayName}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center">
                              <Mail className="w-5 h-5 text-primary" />
                            </div>
                            <div>
                              <p className="text-xs text-muted-foreground">Email</p>
                              <p className="text-sm font-semibold text-foreground truncate">{currentEmail || 'Not set'}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center">
                              <Phone className="w-5 h-5 text-primary" />
                            </div>
                            <div>
                              <p className="text-xs text-muted-foreground">Phone</p>
                              <p className="text-sm font-semibold text-foreground">{formatPhilippinePhoneDisplay(profilePhoneNumber) || 'Not set'}</p>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Right Column - Form Fields */}
                  <div className="lg:w-2/3 p-6 sm:p-8 space-y-8">
                    {/* Personal Information Section */}
                    <div className="space-y-6">
                      <div className="flex items-center gap-3 pb-2 border-b border-border/50">
                        <div className="size-10 rounded-xl bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center">
                          <User className="w-5 h-5 text-primary" />
                        </div>
                        <div>
                          <h4 className="text-lg font-bold text-foreground">Personal Information</h4>
                          <p className="text-xs text-muted-foreground">Update your name and contact details</p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                        <div className="space-y-2">
                          <label className="text-sm font-semibold text-foreground flex items-center gap-2">
                            <User className="w-4 h-4 text-primary" />
                            First Name
                          </label>
                          <input
                            autoFocus
                            type="text"
                            value={editingProfile.firstName}
                            onChange={(e) => handleProfileInputChange("firstName", e.target.value)}
                            className="w-full h-12 px-4 py-3 text-base border border-border/50 rounded-xl bg-background text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all shadow-sm hover:border-border"
                            placeholder="Enter first name"
                          />
                          {firstNameError && (
                            <p className="text-sm text-destructive flex items-center gap-1">
                              <AlertCircle className="w-4 h-4" />
                              {firstNameError}
                            </p>
                          )}
                        </div>

                        <div className="space-y-2">
                          <label className="text-sm font-semibold text-foreground flex items-center gap-2">
                            <User className="w-4 h-4 text-primary" />
                            Last Name
                          </label>
                          <input
                            type="text"
                            value={editingProfile.lastName}
                            onChange={(e) => handleProfileInputChange("lastName", e.target.value)}
                            className="w-full h-12 px-4 py-3 text-base border border-border/50 rounded-xl bg-background text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all shadow-sm hover:border-border"
                            placeholder="Enter last name"
                          />
                          {lastNameError && (
                            <p className="text-sm text-destructive flex items-center gap-1">
                              <AlertCircle className="w-4 h-4" />
                              {lastNameError}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <label className="text-sm font-semibold text-foreground flex items-center gap-2">
                          <Phone className="w-4 h-4 text-primary" />
                          Primary Phone Number
                        </label>
                        <input
                          type="tel"
                          value={formatPhilippinePhoneDisplay(editingProfile.phone)}
                          onChange={(e) => handleProfileInputChange("phone", e.target.value)}
                          className={`w-full h-12 px-4 py-3 text-base border rounded-xl bg-background text-foreground placeholder:text-muted-foreground focus:ring-2 focus:border-primary transition-all shadow-sm hover:border-border/50 ${
                            phoneError
                              ? "border-red-500/50 focus:ring-red-500/50 focus:border-red-500"
                              : "border-border/50 focus:ring-primary/50"
                          }`}
                          placeholder="+639171234567"
                          inputMode="tel"
                          maxLength={PHONE_PH_DISPLAY_MAX_LENGTH}
                        />
                        {phoneError && (
                          <p className="text-sm text-destructive flex items-center gap-1">
                            <AlertCircle className="w-4 h-4" />
                            {phoneError}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Email Section */}
                    <div className="space-y-6 pt-6 border-t border-border/50">
                      <div className="flex items-center gap-3 pb-2 border-b border-border/50">
                        <div className="size-10 rounded-xl bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center">
                          <Mail className="w-5 h-5 text-primary" />
                        </div>
                        <div>
                          <h4 className="text-lg font-bold text-foreground">Email Address</h4>
                          <p className="text-xs text-muted-foreground">Manage your email and verification status</p>
                        </div>
                      </div>

                      <div className="space-y-4">
                        <label className="text-sm font-semibold text-foreground flex items-center gap-2">
                          <Mail className="w-4 h-4 text-primary" />
                          Current Email
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-5 items-center gap-4">
                          <div className="sm:col-span-4 relative">
                            <input
                              type="email"
                              value={maskEmail(currentEmail)}
                              className="w-full h-12 px-4 py-3 text-base border border-border/50 rounded-xl bg-background text-foreground focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all shadow-sm"
                              disabled
                              readOnly
                            />
                            {(isEmailVerified || !!googleProviderEmail) && (
                              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gradient-to-r from-green-100 to-green-50 dark:from-green-900/30 dark:to-green-900/20 text-green-800 dark:text-green-200 text-xs font-semibold border border-green-200 dark:border-green-800 shadow-sm">
                                <Check className="w-3.5 h-3.5" />
                                Verified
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
                              className="sm:col-span-1 h-12 text-sm bg-gradient-to-r from-primary to-primary/90 text-primary-foreground px-4 rounded-xl hover:brightness-110 transition-all shadow-md whitespace-nowrap font-semibold"
                              title="Change email"
                            >
                              Change
                            </button>
                          )}
                        </div>

                        {showEmailChangeForm && (
                          <div className="p-6 rounded-2xl border border-border/50 bg-gradient-to-br from-muted/30 to-muted/10 space-y-4 shadow-sm">
                            <label className="block text-sm font-semibold text-foreground">
                              New Email Address
                            </label>
                            <input
                              ref={newEmailInputRef}
                              type="email"
                              value={newEmail}
                              onChange={(e) => handleEmailInputChange(e.target.value)}
                              placeholder="Enter your new email"
                              className={`w-full h-12 px-4 rounded-xl border bg-background text-foreground focus:outline-none focus:ring-2 transition-all shadow-sm ${
                                newEmailError
                                  ? "border-red-500/50 focus:ring-red-500/50"
                                  : "border-border/50 focus:ring-primary/50"
                              }`}
                            />
                            {newEmailError && (
                              <p className="text-sm text-red-500 flex items-center gap-1">
                                <AlertCircle className="w-4 h-4" />
                                {newEmailError}
                              </p>
                            )}
                            <p className="text-xs text-muted-foreground leading-relaxed">
                              We will send a verification link to this new email. Your current email will only change after you verify that link.
                            </p>
                            <div className="flex flex-col sm:flex-row gap-3 sm:justify-end pt-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setShowEmailChangeForm(false);
                                  setNewEmailError("");
                                }}
                                className="h-11 px-6 rounded-xl border border-border/50 text-foreground hover:bg-muted/50 transition-all font-semibold"
                                disabled={sendingEmailChangeVerification}
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={handleChangeEmailVerification}
                                disabled={sendingEmailChangeVerification}
                                className="h-11 px-6 rounded-xl bg-gradient-to-r from-primary to-primary/90 text-primary-foreground hover:brightness-110 disabled:opacity-50 transition-all font-semibold shadow-md"
                              >
                                {sendingEmailChangeVerification ? "Sending..." : "Send Verification Link"}
                              </button>
                            </div>
                          </div>
                        )}

                        {!isEmailVerified && !googleProviderEmail && (
                          <div className="flex items-start gap-3 p-4 rounded-2xl bg-gradient-to-r from-orange-50 to-orange-100/50 dark:from-orange-900/20 dark:to-orange-900/10 border border-orange-200/50 dark:border-orange-800/30">
                            <div className="size-8 rounded-xl bg-orange-100 dark:bg-orange-900/30 flex items-center justify-center flex-shrink-0 mt-0.5">
                              <Mail className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                            </div>
                            <div className="flex-1">
                              <p className="text-sm font-medium text-orange-900 dark:text-orange-200">Email not verified</p>
                              <p className="text-xs text-orange-700/70 dark:text-orange-300/70 mt-1 mb-3">Verify your email to secure your account</p>
                              <button
                                onClick={handleVerifyEmail}
                                className="px-4 py-2 bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white text-xs font-semibold rounded-xl transition-all shadow-md hover:shadow-lg flex items-center gap-2"
                                title="Click to verify your email"
                              >
                                <Mail className="w-3.5 h-3.5" />
                                Verify Email
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="pt-6 border-t border-border/50">
                      <div className="flex gap-4">
                        <button
                          onClick={() => setShowEditProfileModal(false)}
                          disabled={updatingProfile}
                          className="flex-1 h-12 rounded-xl border border-border/50 text-sm font-semibold text-foreground hover:bg-muted/50 transition-all"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={handleSaveProfile}
                          disabled={updatingProfile || (
                            editingProfile.firstName === originalProfile.firstName &&
                            editingProfile.lastName === originalProfile.lastName &&
                            editingProfile.phone === originalProfile.phone
                          )}
                          className="flex-1 h-12 rounded-xl bg-gradient-to-r from-primary to-primary/90 text-primary-foreground text-sm font-semibold hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 shadow-lg hover:shadow-xl"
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
