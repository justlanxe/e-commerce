import React, { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { usePageTitle } from "../hooks/usePageTitle";
import {
  ArrowLeft,
  Lock,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { useCart } from "../context/CartContext";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { apiService, type UserAddress } from "../services/api";
import {
  getRegions,
  getProvinces,
  getCitiesMunicipalities,
  getCitiesByRegion,
  getBarangays,
  isNCR,
} from "../services/psgc";
import {
  formatPhilippinePhoneDisplay,
  isValidPhilippineE164Phone,
  PHONE_PH_DISPLAY_MAX_LENGTH,
  PHONE_PH_ERROR,
  toPhilippineE164Phone,
} from "../lib/phoneValidation";

type BillingInfo = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  address: string;
  barangay: string;
  city: string;
  province: string;
  zipCode: string;
  country: string;
};

type BillingField = keyof BillingInfo;
type ProvinceOption = {
  name: string;
  code: string;
  regionName: string;
  regionCode: string;
  isNcr: boolean;
};

type CityOption = {
  name: string;
  code: string;
};

type BarangayOption = {
  name: string;
  code: string;
};

type AddressMode = "saved" | "custom";
type AddressLabel = "home" | "work" | "office" | "other";

const ZIP_CODE_REGEX = /^\d{4}$/;
const ADDRESS_LABEL_OPTIONS: Array<{ value: AddressLabel; label: string }> = [
  { value: "home", label: "Home" },
  { value: "work", label: "Work" },
  { value: "office", label: "Office" },
  { value: "other", label: "Other" },
];
const FORM_CONTROL_CLASS =
  "w-full h-12 px-4 rounded-xl border border-border bg-background text-foreground focus:border-primary focus:ring-1 focus:ring-primary transition-colors disabled:opacity-60";
const HELPER_TEXT_WRAPPER_CLASS = "mt-1 min-h-[1rem]";

const getProvinceByName = (
  provinceName: string,
  provinces: ProvinceOption[],
): ProvinceOption | undefined => {
  const trimmed = provinceName.trim().toLowerCase();
  if (!trimmed) return undefined;

  const exact = provinces.find((province) => province.name.toLowerCase() === trimmed);
  if (exact) return exact;

  if (trimmed === "ncr" || trimmed.includes("national capital") || trimmed.includes("metro manila")) {
    return provinces.find((province) => province.name === "Metro Manila");
  }

  return undefined;
};

const splitFullName = (fullName: string): { firstName: string; lastName: string } => {
  const parts = String(fullName || "").trim().split(/\s+/).filter(Boolean);
  return {
    firstName: parts[0] || "",
    lastName: parts.slice(1).join(" "),
  };
};

const Checkout: React.FC = () => {
  usePageTitle("Checkout");
  const {
    cartItems,
    selectedCartItemIds,
    refreshCart,
    isLoading: cartLoading,
  } = useCart();
  const { user } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const userId = user?.uid;
  const userEmail = user?.email || "";

  // Form states
  const [billingInfo, setBillingInfo] = useState<BillingInfo>({
    firstName: "",
    lastName: "",
    email: userEmail,
    phone: "",
    address: "",
    barangay: "",
    city: "",
    province: "",
    zipCode: "",
    country: "Philippines",
  });
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<BillingField, string>>>({});
  const [provinceOptions, setProvinceOptions] = useState<ProvinceOption[]>([]);
  const [cityOptions, setCityOptions] = useState<CityOption[]>([]);
  const [barangayOptions, setBarangayOptions] = useState<BarangayOption[]>([]);
  const [loadingProvinces, setLoadingProvinces] = useState(false);
  const [loadingCities, setLoadingCities] = useState(false);
  const [loadingBarangays, setLoadingBarangays] = useState(false);

  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(
    null,
  );
  const [savedAddresses, setSavedAddresses] = useState<UserAddress[]>([]);
  const [primaryProfilePhone, setPrimaryProfilePhone] = useState("");
  const [primaryProfileFirstName, setPrimaryProfileFirstName] = useState("");
  const [primaryProfileLastName, setPrimaryProfileLastName] = useState("");
  const [addressMode, setAddressMode] = useState<AddressMode>("custom");
  const [customAddressLabel, setCustomAddressLabel] = useState<AddressLabel>("other");
  const [addressLoading, setAddressLoading] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const orderPlacedRef = useRef(false);
  const cartRefreshedRef = useRef(false);

  // Redirect if cart is empty (after loading completes), but not after placing an order
  useEffect(() => {
    const selectedItems = cartItems.filter(
      (item) =>
        selectedCartItemIds.has(item.id) &&
        (item.isPreorder || item.isAvailable !== false) &&
        !(
          !item.isPreorder &&
          typeof item.availableStock === "number" &&
          item.quantity > item.availableStock
        ),
    );

    if (!cartLoading && selectedItems.length === 0 && !orderPlacedRef.current) {
      navigate("/cart");
    }
  }, [cartItems, selectedCartItemIds, cartLoading, navigate]);

  // Scroll to top
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    if (cartRefreshedRef.current) {
      return;
    }

    cartRefreshedRef.current = true;
    void refreshCart();
  }, [refreshCart]);

  useEffect(() => {
    let isMounted = true;

    const loadProvinceOptions = async () => {
      try {
        setLoadingProvinces(true);
        const regions = await getRegions();

        const provinceGroups = await Promise.all(
          regions
            .filter((region) => !isNCR(region.code))
            .map(async (region) => getProvinces(region.code)),
        );

        const regionNameByCode = new Map(
          regions.map((region) => [region.code, region.name]),
        );

        const provinces: ProvinceOption[] = provinceGroups
          .flat()
          .map((province) => ({
            name: province.name,
            code: province.code,
            regionName: regionNameByCode.get(province.regionCode) || "",
            regionCode: province.regionCode,
            isNcr: false,
          }));

        const ncrRegionName =
          regionNameByCode.get("130000000") || "National Capital Region";

        provinces.push({
          name: "Metro Manila",
          code: "130000000",
          regionName: ncrRegionName,
          regionCode: "130000000",
          isNcr: true,
        });

        const uniqueProvinces = Array.from(
          new Map(provinces.map((province) => [province.name, province])).values(),
        ).sort((a, b) => a.name.localeCompare(b.name));

        if (!isMounted) return;
        setProvinceOptions(uniqueProvinces);
      } catch (error) {
        console.error("Error loading provinces:", error);
      } finally {
        if (isMounted) {
          setLoadingProvinces(false);
        }
      }
    };

    loadProvinceOptions();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    const selectedProvince = getProvinceByName(billingInfo.province, provinceOptions);

    if (!selectedProvince) {
      setCityOptions([]);
      setBarangayOptions([]);
      return;
    }

    let isMounted = true;

    const loadCityOptions = async () => {
      try {
        setLoadingCities(true);
        const cities = selectedProvince.isNcr
          ? await getCitiesByRegion(selectedProvince.code)
          : await getCitiesMunicipalities(selectedProvince.code);

        const cityMap = new Map<string, CityOption>();
        cities.forEach((city) => {
          if (!cityMap.has(city.name)) {
            cityMap.set(city.name, {
              name: city.name,
              code: city.code,
            });
          }
        });

        const nextCityOptions = Array.from(cityMap.values()).sort((a, b) =>
          a.name.localeCompare(b.name),
        );

        if (!isMounted) return;

        setCityOptions(nextCityOptions);
        setBarangayOptions([]);

        setBillingInfo((prev) => {
          if (!prev.city || nextCityOptions.some((city) => city.name === prev.city)) {
            return prev;
          }

          return {
            ...prev,
            city: "",
            barangay: "",
          };
        });
      } catch (error) {
        console.error("Error loading cities:", error);
        if (isMounted) {
          setCityOptions([]);
        }
      } finally {
        if (isMounted) {
          setLoadingCities(false);
        }
      }
    };

    void loadCityOptions();

    return () => {
      isMounted = false;
    };
  }, [billingInfo.province, provinceOptions]);

  useEffect(() => {
    const selectedCity = cityOptions.find((city) => city.name === billingInfo.city);

    if (!selectedCity) {
      setBarangayOptions([]);
      return;
    }

    let isMounted = true;

    const loadBarangays = async () => {
      try {
        setLoadingBarangays(true);
        const barangays = await getBarangays(selectedCity.code);

        const barangayMap = new Map<string, BarangayOption>();
        barangays.forEach((barangay) => {
          if (!barangayMap.has(barangay.name)) {
            barangayMap.set(barangay.name, {
              name: barangay.name,
              code: barangay.code,
            });
          }
        });

        const nextBarangayOptions = Array.from(barangayMap.values()).sort((a, b) =>
          a.name.localeCompare(b.name),
        );

        if (!isMounted) return;

        setBarangayOptions(nextBarangayOptions);

        setBillingInfo((prev) => {
          if (!prev.barangay || nextBarangayOptions.some((barangay) => barangay.name === prev.barangay)) {
            return prev;
          }

          return {
            ...prev,
            barangay: "",
          };
        });
      } catch (error) {
        console.error("Error loading barangays:", error);
        if (isMounted) {
          setBarangayOptions([]);
        }
      } finally {
        if (isMounted) {
          setLoadingBarangays(false);
        }
      }
    };

    void loadBarangays();

    return () => {
      isMounted = false;
    };
  }, [billingInfo.city, cityOptions]);

  // Load user's default address and pre-fill billing info
  useEffect(() => {
    const applyAddressToBilling = (address: UserAddress) => {
      const nameParts = address.recipient_name.trim().split(/\s+/);
      const addressFirstName = nameParts[0] || "";
      const addressLastName = nameParts.slice(1).join(" ") || "";
      const addressPhone = toPhilippineE164Phone(address.phone || "");
      const fallbackPhone = toPhilippineE164Phone(primaryProfilePhone || "");

      setBillingInfo((prev) => ({
        ...prev,
        firstName: primaryProfileFirstName || addressFirstName || prev.firstName,
        lastName: primaryProfileLastName || addressLastName || prev.lastName,
        email: userEmail || prev.email,
        phone: fallbackPhone || addressPhone || prev.phone,
        address: address.street_address || prev.address,
        barangay: address.barangay || prev.barangay,
        city: address.city || prev.city,
        province: address.province || address.region || prev.province,
        zipCode: address.postal_code || prev.zipCode,
        country: address.country || "Philippines",
      }));
    };

    const loadDefaultAddress = async () => {
      let resolvedPrimaryPhone = toPhilippineE164Phone(primaryProfilePhone || "");
      let resolvedPrimaryFirstName = primaryProfileFirstName;
      let resolvedPrimaryLastName = primaryProfileLastName;

      try {
        setAddressLoading(true);
        const profile = (await apiService.getUserProfile()) as {
          phone_number?: string;
          user?: {
            first_name?: string;
            last_name?: string;
          };
        };

        const fromDisplayName = splitFullName(user?.displayName || "");
        resolvedPrimaryFirstName =
          String(profile?.user?.first_name || "").trim() || fromDisplayName.firstName;
        resolvedPrimaryLastName =
          String(profile?.user?.last_name || "").trim() || fromDisplayName.lastName;
        resolvedPrimaryPhone = toPhilippineE164Phone(profile?.phone_number || "");

        setPrimaryProfileFirstName(resolvedPrimaryFirstName);
        setPrimaryProfileLastName(resolvedPrimaryLastName);
        setPrimaryProfilePhone(resolvedPrimaryPhone);

        const addresses = await apiService.addresses.getAll();
        setSavedAddresses(addresses);
        const defaultAddr = addresses.find((a) => a.is_default) || addresses[0];

        if (defaultAddr) {
          setAddressMode("saved");
          setSelectedAddressId(defaultAddr.id);
          applyAddressToBilling(defaultAddr);
        } else {
          setAddressMode("custom");
          setSelectedAddressId(null);
          // No saved address — still pre-fill email
          setBillingInfo((prev) => ({
            ...prev,
            firstName: resolvedPrimaryFirstName || prev.firstName,
            lastName: resolvedPrimaryLastName || prev.lastName,
            email: userEmail || prev.email,
            phone: resolvedPrimaryPhone || prev.phone,
          }));
        }
      } catch (error) {
        console.error("Error loading default address:", error);
        setAddressMode("custom");
        setSelectedAddressId(null);
        // Still pre-fill email even if address fetch fails
        setBillingInfo((prev) => ({
          ...prev,
          firstName: resolvedPrimaryFirstName || prev.firstName,
          lastName: resolvedPrimaryLastName || prev.lastName,
          email: userEmail || prev.email,
          phone: resolvedPrimaryPhone || prev.phone,
        }));
      } finally {
        setAddressLoading(false);
      }
    };

    if (userId) {
      loadDefaultAddress();
    } else {
      setAddressLoading(false);
    }
  }, [
    primaryProfileFirstName,
    primaryProfileLastName,
    primaryProfilePhone,
    user?.displayName,
    userEmail,
    userId,
  ]);

  const checkoutItems = cartItems.filter(
    (item) =>
      selectedCartItemIds.has(item.id) &&
      (item.isPreorder || item.isAvailable !== false) &&
      !(
        !item.isPreorder &&
        typeof item.availableStock === "number" &&
        item.quantity > item.availableStock
      ),
  );

  const subtotal = checkoutItems.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  );
  const preorderLines = checkoutItems.filter((item) => item.isPreorder);
  const preorderUnits = preorderLines.reduce((sum, item) => sum + item.quantity, 0);
  const inStockUnits = checkoutItems.reduce(
    (sum, item) => sum + (item.isPreorder ? 0 : item.quantity),
    0,
  );
  const hasPreorderItems = preorderUnits > 0;
  const shipping = subtotal > 50 ? 0 : 5.99;
  const total = subtotal + shipping;

  const handleSavedAddressChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const addressId = Number(e.target.value);
    const selectedAddress = savedAddresses.find((address) => address.id === addressId);

    if (!selectedAddress) {
      return;
    }

    const nameParts = selectedAddress.recipient_name.trim().split(/\s+/);
    const addressFirstName = nameParts[0] || "";
    const addressLastName = nameParts.slice(1).join(" ") || "";

    setAddressMode("saved");
    setSelectedAddressId(selectedAddress.id);

    setBillingInfo((prev) => ({
      ...prev,
      firstName: primaryProfileFirstName || addressFirstName || prev.firstName,
      lastName: primaryProfileLastName || addressLastName || prev.lastName,
      phone:
        toPhilippineE164Phone(primaryProfilePhone || "") ||
        toPhilippineE164Phone(selectedAddress.phone || "") ||
        prev.phone,
      address: selectedAddress.street_address || prev.address,
      barangay: selectedAddress.barangay || prev.barangay,
      city: selectedAddress.city || prev.city,
      province: selectedAddress.province || selectedAddress.region || prev.province,
      zipCode: selectedAddress.postal_code || prev.zipCode,
      country: selectedAddress.country || "Philippines",
    }));
  };

  const switchAddressMode = (mode: AddressMode) => {
    if (mode === "saved") {
      if (savedAddresses.length === 0) {
        return;
      }

      const currentAddress =
        savedAddresses.find((address) => address.id === selectedAddressId) ||
        savedAddresses[0];

      setSelectedAddressId(currentAddress.id);
      handleSavedAddressChange({
        target: { value: String(currentAddress.id) },
      } as React.ChangeEvent<HTMLSelectElement>);
      return;
    }

    setAddressMode("custom");
  };

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
  ) => {
    const { name, value } = e.target;

    setBillingInfo((prev) => {
      if (name === "phone") {
        const sanitizedPhone = toPhilippineE164Phone(value);
        return {
          ...prev,
          phone: sanitizedPhone,
        };
      }

      if (name === "firstName" || name === "lastName") {
        const sanitizedName = value.replace(/\d/g, "");
        return {
          ...prev,
          [name]: sanitizedName,
        };
      }

      if (name === "zipCode") {
        const sanitizedZipCode = value.replace(/\D/g, "").slice(0, 4);
        return {
          ...prev,
          zipCode: sanitizedZipCode,
        };
      }

      if (name === "province") {
        return {
          ...prev,
          province: value,
          city: "",
          barangay: "",
        };
      }

      if (name === "city") {
        return {
          ...prev,
          city: value,
          barangay: "",
        };
      }

      return {
        ...prev,
        [name]: value,
      };
    });

    if (fieldErrors[name as BillingField]) {
      setFieldErrors((prev) => ({ ...prev, [name]: "" }));
    }
  };

  const validateBillingInfo = (): string | null => {
    const errors: Partial<Record<BillingField, string>> = {};

    if (!billingInfo.firstName.trim() || !/^[A-Za-z\s'.-]+$/.test(billingInfo.firstName.trim())) {
      errors.firstName = "First name must contain letters only (no numbers).";
    }

    if (!billingInfo.lastName.trim() || !/^[A-Za-z\s'.-]+$/.test(billingInfo.lastName.trim())) {
      errors.lastName = "Last name must contain letters only (no numbers).";
    }

    const normalizedPhone = toPhilippineE164Phone(billingInfo.phone.trim());
    if (!normalizedPhone) {
      errors.phone = PHONE_PH_ERROR;
    } else if (!isValidPhilippineE164Phone(normalizedPhone)) {
      errors.phone = PHONE_PH_ERROR;
    }

    const selectedProvince = getProvinceByName(billingInfo.province, provinceOptions);
    if (!selectedProvince) {
      errors.province = "Please select a valid province.";
    }

    if (!billingInfo.city.trim()) {
      errors.city = "Please select a city.";
    } else if (cityOptions.length > 0 && !cityOptions.some((city) => city.name === billingInfo.city)) {
      errors.city = "Please select a city from the selected province.";
    }

    if (!billingInfo.barangay.trim()) {
      errors.barangay = "Barangay is required.";
    } else if (
      barangayOptions.length > 0 &&
      !barangayOptions.some((barangay) => barangay.name === billingInfo.barangay)
    ) {
      errors.barangay = "Please select a barangay from the selected city.";
    }

    if (!billingInfo.address.trim()) {
      errors.address = "Street address / house number is required.";
    }

    if (!ZIP_CODE_REGEX.test(billingInfo.zipCode.trim())) {
      errors.zipCode = "ZIP code must be exactly 4 digits.";
    }

    setFieldErrors(errors);

    if (Object.keys(errors).length > 0) {
      return null;
    }

    return normalizedPhone;
  };

  const handleSubmit = async (e: React.FormEvent | React.MouseEvent) => {
    e.preventDefault();

    const normalizedPhone =
      addressMode === "custom"
        ? validateBillingInfo()
        : toPhilippineE164Phone(billingInfo.phone.trim());
    if (!normalizedPhone) {
      addToast("Please correct the highlighted checkout fields.", "error");
      return;
    }

    if (checkoutItems.length === 0) {
      addToast(
        "No available selected items for checkout.",
        "error",
      );
      return;
    }

    setIsProcessing(true);

    try {
      let addressIdForOrder = addressMode === "saved" ? selectedAddressId : null;

      if (addressMode === "saved" && !addressIdForOrder) {
        addToast("Please select a saved address or switch to custom details.", "error");
        setIsProcessing(false);
        return;
      }

      if (!addressIdForOrder) {
        const selectedProvinceOption = provinceOptions.find(
          (p) => p.name === billingInfo.province,
        );

        if (!selectedProvinceOption) {
          addToast("Unable to create address: invalid province selected.", "error");
          setIsProcessing(false);
          return;
        }

        const selectedCityOption = cityOptions.find((city) => city.name === billingInfo.city);
        const selectedBarangayOption = barangayOptions.find(
          (barangay) => barangay.name === billingInfo.barangay,
        );

          const addressPayload = {
            label: customAddressLabel,
          recipient_name: `${billingInfo.firstName} ${billingInfo.lastName}`,
          phone: normalizedPhone,
          street_address: billingInfo.address,
          barangay: billingInfo.barangay,
          city: billingInfo.city,
          province: billingInfo.province,
          region: selectedProvinceOption.regionName || selectedProvinceOption.name,
          postal_code: billingInfo.zipCode,
          country: billingInfo.country,
          region_code: selectedProvinceOption.regionCode,
          province_code: selectedProvinceOption.isNcr
            ? ""
            : selectedProvinceOption.code,
          city_code: selectedCityOption?.code || "",
          barangay_code: selectedBarangayOption?.code || "",
          is_default: false,
          notes: "",
          };

          const newAddress = await apiService.addresses.create(addressPayload);
        addressIdForOrder = newAddress.id;
      }

      const order = await apiService.createOrder({
        address_id: addressIdForOrder,
        customer_notes: "",
        cart_item_ids: checkoutItems
          .map((item) => item.backendId)
          .filter((id): id is number => typeof id === "number"),
      });

      // Prevent the empty-cart redirect from firing after clearCart
      orderPlacedRef.current = true;

      await refreshCart();

      if (order.preorder_confirmation) {
        addToast(order.preorder_confirmation, "info");
      }
      if (order.skipped_items && order.skipped_items.length > 0) {
        addToast(
          `${order.skipped_items.length} item(s) were skipped because they are unavailable.`,
          "info",
        );
      }

      if (user?.uid) {
        const unreadFlagKey = `dashboard:ordersUnread:${user.uid}`;
        const countKey = `orders:unseenCount:${user.uid}`;
        window.localStorage.setItem(unreadFlagKey, "1");
        const prev = parseInt(window.localStorage.getItem(countKey) || "0", 10);
        window.localStorage.setItem(countKey, String(prev + 1));
        window.dispatchEvent(new Event("orders-notification-updated"));
      }

      // Redirect to PayMongo checkout if URL is available
      if (order.checkout_url) {
        window.location.href = order.checkout_url;
        return;
      }

      // Fallback: PayMongo not configured or session creation failed
      if (order.payment_error) {
        addToast(order.payment_error, "info");
      }
      addToast(
        `Order ${order.order_number} placed successfully!`,
        "success",
      );
      navigate("/dashboard");
    } catch (err: unknown) {
      console.error("[Checkout] Order error:", err);
      const error = err as {
        response?: { data?: { error?: string; detail?: string; [key: string]: unknown } };
        message?: string;
      };

      let message = "Payment failed. Please try again.";

      if (error?.response?.data) {
        const data = error.response.data;
        if (typeof data === "object" && data !== null) {
          const keys = Object.keys(data);
          if (keys.length > 0 && keys[0] !== "error" && keys[0] !== "detail") {
            const firstError = data[keys[0]];
            if (Array.isArray(firstError) && firstError.length > 0) {
              message = `Address error: ${firstError[0]}`;
            } else if (typeof firstError === "string") {
              message = `Address error: ${firstError}`;
            }
          }
        }

          if (typeof data === "object" && data !== null && "error" in data) {
            const errorData = data as Record<string, unknown>;
            if (typeof errorData.error === "string") {
              message = errorData.error;
            }
          } else if (typeof data === "object" && data !== null && "detail" in data) {
            const errorData = data as Record<string, unknown>;
            if (typeof errorData.detail === "string") {
              message = errorData.detail;
            }
        }
      } else if (error?.message) {
        message = error.message;
      }

      addToast(message, "error");
    } finally {
      setIsProcessing(false);
    }
  };


  const selectedProvince = getProvinceByName(billingInfo.province, provinceOptions);
  const shouldIncludeCurrentProvinceOption =
    Boolean(billingInfo.province) && !selectedProvince;
  const shouldIncludeCurrentCityOption =
    Boolean(billingInfo.city) && !cityOptions.some((city) => city.name === billingInfo.city);
  const shouldIncludeCurrentBarangayOption =
    Boolean(billingInfo.barangay) &&
    !barangayOptions.some((barangay) => barangay.name === billingInfo.barangay);
  const isUsingSavedAddress = addressMode === "saved";
  const selectedSavedAddress = savedAddresses.find(
    (address) => address.id === selectedAddressId,
  );

  return (
    <div className="relative flex min-h-screen flex-col">
      <Header />

      <main className="flex-1 bg-background" style={{ scrollbarGutter: "stable" }}>
        {/* Hero */}
        <section className="relative bg-gradient-to-br from-primary/5 via-background to-background border-b border-border overflow-hidden">
          <div className="absolute inset-0 pointer-events-none">
            <div className="absolute top-0 right-0 w-96 h-96 bg-primary/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/3"></div>
          </div>
          <div className="max-w-7xl mx-auto px-4 md:px-10 py-8 md:py-12 relative z-10">
            <Link
              to="/cart"
              className="inline-flex items-center gap-2 text-muted-foreground hover:text-primary transition-colors mb-4"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Cart
            </Link>
            <h1 className="text-3xl md:text-4xl font-bold text-foreground">
              Checkout
            </h1>
            <p className="text-muted-foreground mt-1">
              Complete your purchase securely
            </p>

            {/* Progress Steps */}
            <div className="flex items-center gap-3 mt-6">
              {["Cart", "Checkout", "Confirmation"].map((step, i) => (
                <div key={step} className="flex items-center gap-3">
                  <div
                    className={`flex items-center gap-2 ${i <= 1 ? "text-primary" : "text-muted-foreground"}`}
                  >
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${i <= 1 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}
                    >
                      {i < 1 ? (
                        <svg
                          className="w-3.5 h-3.5"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={3}
                            d="M5 13l4 4L19 7"
                          />
                        </svg>
                      ) : (
                        i + 1
                      )}
                    </div>
                    <span className="text-sm font-medium hidden sm:inline">
                      {step}
                    </span>
                  </div>
                  {i < 2 && (
                    <div
                      className={`w-8 md:w-16 h-0.5 ${i < 1 ? "bg-primary" : "bg-border"}`}
                    ></div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>

        <div className="max-w-7xl mx-auto px-4 md:px-10 py-8 md:py-12">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Billing & Payment Form */}
            <div className="lg:col-span-2">
              <form onSubmit={handleSubmit} className="space-y-8">
                {/* Billing Information */}
                <div className="bg-card border border-border rounded-2xl p-6">
                  <h2 className="text-xl font-bold text-foreground mb-6">
                    Billing Information
                  </h2>

                  {addressLoading ? (
                    <div className="flex items-center justify-center py-8 gap-2 text-muted-foreground">
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>Loading your saved address...</span>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {savedAddresses.length > 0 && (
                        <div className="space-y-2">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                            <label htmlFor="checkout-saved-address" className="block text-sm font-medium text-foreground mb-2">
                              Saved Billing Address
                            </label>
                            <select
                              id="checkout-saved-address"
                              value={selectedAddressId ?? ""}
                              onChange={handleSavedAddressChange}
                              disabled={addressMode === "custom"}
                              className={FORM_CONTROL_CLASS}
                            >
                              {savedAddresses.map((address) => (
                                <option key={address.id} value={address.id}>
                                  {address.label_display} - {address.city}, {address.province}
                                  {address.is_default ? " (Default)" : ""}
                                </option>
                              ))}
                            </select>
                            {isUsingSavedAddress && selectedSavedAddress && (
                              <div className="mt-2 rounded-lg border border-border bg-muted/50 p-3 text-xs text-muted-foreground space-y-1">
                                <p className="font-medium text-foreground">
                                  {selectedSavedAddress.recipient_name}
                                </p>
                                <p>{selectedSavedAddress.phone}</p>
                                <p>{selectedSavedAddress.full_address}</p>
                              </div>
                            )}
                            </div>
                            <div className="flex w-full gap-2 md:pt-7">
                              <button
                                type="button"
                                onClick={() => switchAddressMode("saved")}
                                className={`flex-1 h-12 px-3 rounded-xl border text-sm font-medium transition-colors ${
                                  isUsingSavedAddress
                                    ? "border-primary bg-primary/10 text-primary"
                                    : "border-border hover:border-primary hover:text-primary"
                                }`}
                              >
                                Use Saved Address
                              </button>
                              <button
                                type="button"
                                onClick={() => switchAddressMode("custom")}
                                className={`flex-1 h-12 px-3 rounded-xl border text-sm font-medium transition-colors ${
                                  !isUsingSavedAddress
                                    ? "border-primary bg-primary/10 text-primary"
                                    : "border-border hover:border-primary hover:text-primary"
                                }`}
                              >
                                Use Custom Address
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="checkout-address-label" className="block text-sm font-medium text-foreground mb-2">
                          Address Label *
                        </label>
                        <select
                          id="checkout-address-label"
                          value={customAddressLabel}
                          onChange={(e) => setCustomAddressLabel(e.target.value as AddressLabel)}
                          disabled={isUsingSavedAddress}
                          className={FORM_CONTROL_CLASS}
                        >
                          {ADDRESS_LABEL_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                        <div className={HELPER_TEXT_WRAPPER_CLASS}>
                          {!isUsingSavedAddress && (
                            <p className="text-xs text-muted-foreground">
                              This label will be used when saving this address from checkout.
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="hidden md:block" aria-hidden="true"></div>

                      <div>
                        <label htmlFor="checkout-first-name" className="block text-sm font-medium text-foreground mb-2">
                          First Name *
                        </label>
                        <input
                          id="checkout-first-name"
                          type="text"
                          name="firstName"
                          required
                          value={billingInfo.firstName}
                          onChange={handleInputChange}
                          disabled={isUsingSavedAddress}
                          title="Use letters only. Numbers are not allowed."
                          className={FORM_CONTROL_CLASS}
                          placeholder="Enter your first name"
                        />
                        <div className={HELPER_TEXT_WRAPPER_CLASS}>
                          {fieldErrors.firstName && (
                            <p className="text-xs text-red-500">{fieldErrors.firstName}</p>
                          )}
                        </div>
                      </div>

                      <div>
                        <label htmlFor="checkout-last-name" className="block text-sm font-medium text-foreground mb-2">
                          Last Name *
                        </label>
                        <input
                          id="checkout-last-name"
                          type="text"
                          name="lastName"
                          required
                          value={billingInfo.lastName}
                          onChange={handleInputChange}
                          disabled={isUsingSavedAddress}
                          title="Use letters only. Numbers are not allowed."
                          className={FORM_CONTROL_CLASS}
                          placeholder="Enter your last name"
                        />
                        <div className={HELPER_TEXT_WRAPPER_CLASS}>
                          {fieldErrors.lastName && (
                            <p className="text-xs text-red-500">{fieldErrors.lastName}</p>
                          )}
                        </div>
                      </div>

                      <div>
                        <label htmlFor="checkout-email" className="block text-sm font-medium text-foreground mb-2">
                          Email Address *
                        </label>
                        <input
                          id="checkout-email"
                          type="email"
                          name="email"
                          required
                          value={billingInfo.email}
                          onChange={handleInputChange}
                          className={FORM_CONTROL_CLASS}
                          placeholder="Enter your email"
                        />
                        <div className={HELPER_TEXT_WRAPPER_CLASS} />
                      </div>

                      <div>
                        <label htmlFor="checkout-phone" className="block text-sm font-medium text-foreground mb-2">
                          Phone Number *
                        </label>
                        <input
                          id="checkout-phone"
                          type="tel"
                          name="phone"
                          required
                          value={formatPhilippinePhoneDisplay(billingInfo.phone)}
                          onChange={handleInputChange}
                          disabled={isUsingSavedAddress}
                          inputMode="tel"
                          maxLength={PHONE_PH_DISPLAY_MAX_LENGTH}
                          title="Phone number must be in PH +63 format"
                          className={FORM_CONTROL_CLASS}
                          placeholder="+63 917 1234 567"
                        />
                        <div className={HELPER_TEXT_WRAPPER_CLASS}>
                          {fieldErrors.phone && (
                            <p className="text-xs text-red-500">{fieldErrors.phone}</p>
                          )}
                        </div>
                      </div>

                      <div className="md:col-span-2">
                        <label htmlFor="checkout-address" className="block text-sm font-medium text-foreground mb-2">
                          Street Address / House No. *
                        </label>
                        <input
                          id="checkout-address"
                          type="text"
                          name="address"
                          required
                          value={billingInfo.address}
                          onChange={handleInputChange}
                          disabled={isUsingSavedAddress}
                          className={FORM_CONTROL_CLASS}
                          placeholder="e.g. Block 10 Lot 4, Purok 3"
                        />
                        <div className="mt-1 min-h-[2rem]">
                          <p className="text-xs text-muted-foreground">
                            Enter street/house details only. Barangay, city, province, and ZIP are selected below.
                          </p>
                          {fieldErrors.address && (
                            <p className="text-xs text-red-500">{fieldErrors.address}</p>
                          )}
                        </div>
                      </div>

                      <div>
                        <label htmlFor="checkout-city" className="block text-sm font-medium text-foreground mb-2">
                          City *
                        </label>
                        <select
                          id="checkout-city"
                          name="city"
                          required
                          value={billingInfo.city}
                          onChange={handleInputChange}
                          disabled={!billingInfo.province || isUsingSavedAddress}
                          title="Select city based on selected province"
                          className={FORM_CONTROL_CLASS}
                        >
                          <option value="">
                            {!billingInfo.province
                              ? "Select a province first"
                              : loadingCities
                                ? "Loading cities..."
                                : "Select City / Municipality"}
                          </option>
                          {shouldIncludeCurrentCityOption && (
                            <option value={billingInfo.city}>{billingInfo.city}</option>
                          )}
                          {cityOptions.map((city) => (
                            <option key={city.code} value={city.name}>
                              {city.name}
                            </option>
                          ))}
                        </select>
                        <div className={HELPER_TEXT_WRAPPER_CLASS}>
                          {fieldErrors.city && (
                            <p className="text-xs text-red-500">{fieldErrors.city}</p>
                          )}
                        </div>
                      </div>

                      <div>
                        <label htmlFor="checkout-barangay" className="block text-sm font-medium text-foreground mb-2">
                          Barangay *
                        </label>
                        <select
                          id="checkout-barangay"
                          name="barangay"
                          required
                          value={billingInfo.barangay}
                          onChange={handleInputChange}
                          disabled={!billingInfo.city || isUsingSavedAddress}
                          title="Select barangay based on selected city"
                          className={FORM_CONTROL_CLASS}
                        >
                          <option value="">
                            {!billingInfo.city
                              ? "Select a city first"
                              : loadingBarangays
                                ? "Loading barangays..."
                                : "Select Barangay"}
                          </option>
                          {shouldIncludeCurrentBarangayOption && (
                            <option value={billingInfo.barangay}>{billingInfo.barangay}</option>
                          )}
                          {barangayOptions.map((barangay) => (
                            <option key={barangay.code} value={barangay.name}>
                              {barangay.name}
                            </option>
                          ))}
                        </select>
                        <div className={HELPER_TEXT_WRAPPER_CLASS}>
                          {fieldErrors.barangay && (
                            <p className="text-xs text-red-500">{fieldErrors.barangay}</p>
                          )}
                        </div>
                      </div>

                      <div>
                        <label htmlFor="checkout-province" className="block text-sm font-medium text-foreground mb-2">
                          Province *
                        </label>
                        <select
                          id="checkout-province"
                          name="province"
                          required
                          value={billingInfo.province}
                          onChange={handleInputChange}
                          disabled={isUsingSavedAddress}
                          title="Select your province"
                          className={FORM_CONTROL_CLASS}
                        >
                          <option value="">
                            {loadingProvinces ? "Loading provinces..." : "Select Province"}
                          </option>
                          {shouldIncludeCurrentProvinceOption && (
                            <option value={billingInfo.province}>{billingInfo.province}</option>
                          )}
                          {provinceOptions.map((province) => (
                            <option key={province.code} value={province.name}>
                              {province.name}
                            </option>
                          ))}
                        </select>
                        <div className={HELPER_TEXT_WRAPPER_CLASS}>
                          {fieldErrors.province && (
                            <p className="text-xs text-red-500">{fieldErrors.province}</p>
                          )}
                        </div>
                      </div>

                      <div>
                        <label htmlFor="checkout-zip" className="block text-sm font-medium text-foreground mb-2">
                          ZIP Code *
                        </label>
                        <input
                          id="checkout-zip"
                          type="text"
                          name="zipCode"
                          required
                          value={billingInfo.zipCode}
                          onChange={handleInputChange}
                          disabled={isUsingSavedAddress}
                          pattern="[0-9]{4}"
                          maxLength={4}
                          title="Philippine ZIP code must be exactly 4 digits"
                          className={FORM_CONTROL_CLASS}
                          placeholder="Enter ZIP code"
                        />
                        <div className={HELPER_TEXT_WRAPPER_CLASS}>
                          {fieldErrors.zipCode && (
                            <p className="text-xs text-red-500">{fieldErrors.zipCode}</p>
                          )}
                        </div>
                      </div>

                      <div>
                        <label htmlFor="checkout-country" className="block text-sm font-medium text-foreground mb-2">
                          Country
                        </label>
                        <input
                          id="checkout-country"
                          type="text"
                          name="country"
                          value={billingInfo.country}
                          readOnly
                          title="Country"
                          className="w-full h-12 px-4 rounded-xl border border-border bg-muted text-muted-foreground"
                        />
                        <div className={HELPER_TEXT_WRAPPER_CLASS} />
                      </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Payment Method — PayMongo */}
                <div className="bg-card border border-border rounded-2xl p-6">
                  <h2 className="text-xl font-bold text-foreground mb-6">
                    Payment Method
                  </h2>

                  <div className="flex items-start gap-4 p-4 rounded-xl border border-primary/30 bg-primary/5">
                    <ShieldCheck className="w-8 h-8 text-primary flex-shrink-0 mt-0.5" />
                    <div className="space-y-2">
                      <p className="font-semibold text-foreground">
                        Secure Online Payment via PayMongo
                      </p>
                      <p className="text-sm text-muted-foreground">
                        After placing your order, you will be redirected to PayMongo&apos;s secure payment page where you can pay using:
                      </p>
                      <div className="flex flex-wrap gap-2 mt-2">
                        {["GCash", "Maya", "GrabPay", "Visa / Mastercard", "BPI", "UnionBank"].map((method) => (
                          <span
                            key={method}
                            className="inline-flex items-center px-2.5 py-1 rounded-full bg-background border border-border text-xs font-medium text-foreground"
                          >
                            {method}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Security Notice */}
                <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-xl p-4">
                  <div className="flex items-center gap-3">
                    <Lock className="w-5 h-5 text-green-600" />
                    <div>
                      <p className="text-sm font-medium text-green-800 dark:text-green-300">
                        Secure Payment
                      </p>
                      <p className="text-xs text-green-600 dark:text-green-400">
                        Your payment information is encrypted and secure. We
                        never store your payment details.
                      </p>
                    </div>
                  </div>
                </div>
              </form>
            </div>

            {/* Order Summary */}
            <div className="lg:col-span-1">
              <div className="bg-card border border-border rounded-2xl p-6 sticky top-8">
                <h2 className="text-xl font-bold text-foreground mb-6">
                  Order Summary
                </h2>

                {/* Cart Items */}
                <div className="space-y-4 mb-6">
                  {checkoutItems.map((item) => (
                    <div key={item.id} className="flex gap-3">
                      <div className="w-16 h-16 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                        {item.image ? (
                          <img
                            src={item.image}
                            alt={item.name}
                            className="w-full h-full object-cover rounded-lg"
                          />
                        ) : (
                          <div className="text-primary text-xs">IMG</div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-foreground text-sm truncate">
                          {item.name}
                        </p>
                        {item.variant && (
                          <p className="text-xs text-muted-foreground">
                            {item.variant}
                          </p>
                        )}
                        {item.isPersonalized && (
                          <span className="inline-flex items-center gap-1 mt-0.5 px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 text-[10px] font-medium">
                            ✦ Personalized
                          </span>
                        )}
                        {(() => {
                          if (!item.isPersonalized || !item.designPayload || typeof item.designPayload !== "object") return null;
                          const dp = item.designPayload as Record<string, unknown>;
                          const overSurcharges: { amount: number; label: string }[] = [];
                          if (dp.oversizeSurcharges && typeof dp.oversizeSurcharges === "object") {
                            overSurcharges.push(...Object.values(dp.oversizeSurcharges as Record<string, { amount: number; label: string }>));
                          } else if (dp.oversizeSurcharge && typeof dp.oversizeSurcharge === "object") {
                            overSurcharges.push(dp.oversizeSurcharge as { amount: number; label: string });
                          }
                          const multiS = dp.multiElementSurcharge as { amount: number; label: string } | undefined;
                          const multiTextS = dp.multiTextPlacementSurcharge as { amount: number; label: string } | undefined;
                          const comboS = dp.elementTextComboSurcharge as { amount: number; label: string } | undefined;
                          const largeFontS = dp.largeFontSurcharge as { amount: number; label: string } | undefined;
                          if (overSurcharges.length === 0 && !multiS && !multiTextS && !comboS && !largeFontS) return null;
                          return (
                            <>
                              {overSurcharges.map((s, i) => (
                                <p key={i} className="text-[11px] text-orange-500 font-medium mt-0.5">+₱{s.amount}.00 · {s.label}</p>
                              ))}
                              {multiS && <p className="text-[11px] text-orange-500 font-medium mt-0.5">+₱{multiS.amount}.00 · {multiS.label}</p>}
                              {multiTextS && <p className="text-[11px] text-orange-500 font-medium mt-0.5">+₱{multiTextS.amount}.00 · {multiTextS.label}</p>}
                              {comboS && <p className="text-[11px] text-orange-500 font-medium mt-0.5">+₱{comboS.amount}.00 · {comboS.label}</p>}
                              {largeFontS && <p className="text-[11px] text-orange-500 font-medium mt-0.5">+₱{largeFontS.amount}.00 · {largeFontS.label}</p>}
                            </>
                          );
                        })()}
                        {item.isPreorder && (
                          <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 text-[10px] font-medium">
                            Pre-order
                          </span>
                        )}
                        {item.designName && (
                          <p className="text-[11px] text-muted-foreground mt-1 truncate">
                            Design: {item.designName}
                          </p>
                        )}
                        {item.isPreorder && (
                          <p className="text-[11px] text-amber-700 dark:text-amber-300 mt-1">
                            {item.preorderMessage || "This item will ship once stock becomes available."}
                          </p>
                        )}
                        <div className="flex items-center justify-between mt-1">
                          <span className="text-xs text-muted-foreground">
                            Qty: {item.quantity}
                          </span>
                          <span className="font-medium text-sm">
                            ₱{(item.price * item.quantity).toFixed(2)}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Order Totals */}
                <div className="space-y-3 mb-6">
                  {hasPreorderItems && (
                    <div className="rounded-lg border border-amber-300/60 bg-amber-50/60 dark:bg-amber-900/10 p-3">
                      <p className="text-xs font-medium text-amber-800 dark:text-amber-300">
                        Split fulfillment: {inStockUnits} in-stock unit(s), {preorderUnits} pre-order unit(s)
                      </p>
                    </div>
                  )}

                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Subtotal</span>
                    <span className="font-medium">₱{subtotal.toFixed(2)}</span>
                  </div>
                  {hasPreorderItems && (
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Pre-order Items</span>
                      <span className="font-medium text-amber-700 dark:text-amber-300">
                        {preorderUnits}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Shipping</span>
                    <span className="font-medium">
                      {shipping === 0 ? (
                        <span className="text-green-600">FREE</span>
                      ) : (
                        `₱${shipping.toFixed(2)}`
                      )}
                    </span>
                  </div>
                  <div className="border-t border-border pt-3">
                    <div className="flex justify-between">
                      <span className="text-lg font-bold">Total</span>
                      <span className="text-xl font-bold text-primary">
                        ₱{total.toFixed(2)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Place Order Button */}
                <button
                  type="button"
                  disabled={isProcessing || checkoutItems.length === 0}
                  onClick={handleSubmit}
                  className="w-full h-12 rounded-full bg-primary text-primary-foreground text-base font-bold hover:brightness-95 hover:scale-105 transition-all mb-3 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
                >
                  {isProcessing ? (
                    <div className="flex items-center justify-center gap-2">
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                      Processing...
                    </div>
                  ) : (
                    `Proceed to Payment - ₱${total.toFixed(2)}`
                  )}
                </button>

                <p className="text-xs text-muted-foreground text-center">
                  By placing your order, you agree to our Terms of Service and
                  Privacy Policy.
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default Checkout;
