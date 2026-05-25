import React, { useState, useEffect, useRef } from "react";
import { MapContainer, TileLayer, useMap, useMapEvent } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { Link, useNavigate } from "react-router-dom";
import { usePageTitle } from "../hooks/usePageTitle";
import {
  ArrowLeft,
  Lock,
  Loader2,
  ShieldCheck,
  MapPin,
  Navigation,
  PenLine,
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
  "w-full h-9 md:h-12 px-2 md:px-4 text-sm rounded-xl border border-border bg-background text-foreground focus:border-primary focus:ring-1 focus:ring-primary transition-colors disabled:opacity-60";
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

type LatLng = { lat: number; lng: number };

interface SearchableSelectOption {
  value: string;
  label: string;
}

function SearchableSelect({
  id,
  value,
  onChange,
  options,
  placeholder,
  disabled,
  className,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: SearchableSelectOption[];
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const containerRef = React.useRef<HTMLDivElement>(null);
  const searchRef = React.useRef<HTMLInputElement>(null);

  const filtered = search.trim()
    ? options.filter((o) => o.label.toLowerCase().includes(search.toLowerCase()))
    : options;

  const selectedLabel = options.find((o) => o.value === value)?.label || "";

  React.useEffect(() => {
    if (open) setTimeout(() => searchRef.current?.focus(), 50);
    else setSearch("");
  }, [open]);

  React.useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  return (
    <div ref={containerRef} className="relative" id={id}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className={`${className} flex items-center justify-between text-left ${!value ? "text-muted-foreground" : ""}`}
      >
        <span className="truncate">{selectedLabel || placeholder || "Select..."}</span>
        <svg className="w-4 h-4 ml-1 flex-shrink-0 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <div className="absolute left-0 right-0 top-full mt-1 bg-popover border border-border rounded-xl shadow-lg z-[9999] overflow-hidden">
          <div className="p-2 border-b border-border">
            <input
              ref={searchRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search..."
              className="w-full h-8 px-3 text-sm rounded-lg border border-border bg-background text-foreground focus:outline-none focus:border-primary"
            />
          </div>
          <ul className="max-h-52 overflow-y-auto">
            {filtered.length === 0 && (
              <li className="px-3 py-2 text-sm text-muted-foreground">No results</li>
            )}
            {filtered.map((o) => (
              <li key={o.value}>
                <button
                  type="button"
                  onClick={() => { onChange(o.value); setOpen(false); }}
                  className={`w-full text-left px-3 py-2 text-sm hover:bg-accent transition-colors ${o.value === value ? "font-semibold text-primary" : "text-foreground"}`}
                >
                  {o.label}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function MapMoveHandler({ onChange }: { onChange: (loc: LatLng) => void }) {
  const map = useMap();
  useMapEvent("moveend", () => {
    const c = map.getCenter();
    onChange({ lat: c.lat, lng: c.lng });
  });
  return null;
}

function FlyToLocation({ flyTo }: { flyTo: LatLng | null }) {
  const map = useMap();
  useEffect(() => {
    if (flyTo) map.flyTo([flyTo.lat, flyTo.lng], 17, { duration: 1.2 });
  }, [flyTo, map]);
  return null;
}

function AddressMiniMap({ lat, lng }: { lat: number; lng: number }) {
  const [zoomed, setZoomed] = React.useState(false);
  const d = zoomed ? 0.002 : 0.008;
  const src = `https://www.openstreetmap.org/export/embed.html?bbox=${lng - d},${lat - d},${lng + d},${lat + d}&layer=mapnik&marker=${lat},${lng}`;
  return (
    <div className="relative mt-2 rounded-lg overflow-hidden border border-border" style={{ height: 148 }}>
      <iframe
        title="Pinned location"
        width="100%"
        height="200"
        style={{ border: 0, display: "block", marginBottom: -52 }}
        src={src}
      />
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); setZoomed((z) => !z); }}
        className="absolute bottom-2 right-2 flex items-center gap-1 px-2 py-1 rounded-lg bg-white/90 dark:bg-gray-900/90 backdrop-blur-sm border border-border shadow text-xs font-medium text-foreground hover:bg-white transition-all"
      >
        <MapPin className="w-3 h-3 text-primary" />
        {zoomed ? "Zoom out" : "Go to pin"}
      </button>
    </div>
  );
}

const Checkout: React.FC = () => {
  const [customPinLocation, setCustomPinLocation] = useState<LatLng>({ lat: 14.5995, lng: 120.9842 });
  const [customFlyTo, setCustomFlyTo] = useState<LatLng | null>(null);
  const [gettingLocation, setGettingLocation] = useState(false);
  const [pinConfirmed, setPinConfirmed] = useState(false);
  const geocodeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const orderSummaryRef = useRef<HTMLDivElement>(null);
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

  useEffect(() => {
    if (addressMode === "saved") return;
    const { barangay, city, province } = billingInfo;
    if (!city) return;

    let cancelled = false;
    if (geocodeTimerRef.current) clearTimeout(geocodeTimerRef.current);

    geocodeTimerRef.current = setTimeout(async () => {
      // Use only dropdown-selected fields — free-text street address is excluded
      // because users often type the full address there, creating duplicate noise.
      const parts = [barangay, city, province, "Philippines"]
        .map((s) => s?.trim())
        .filter(Boolean);
      if (parts.length < 2) return;
      try {
        const query = encodeURIComponent(parts.join(", "));
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?q=${query}&format=json&limit=1&countrycodes=ph`,
          { headers: { "Accept-Language": "en" } },
        );
        const data = (await res.json()) as Array<{ lat: string; lon: string }>;
        if (!cancelled && data.length > 0) {
          const loc = { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) };
          setCustomPinLocation(loc);
          setCustomFlyTo(loc);
        }
      } catch { /* silent */ }
    }, 800);

    return () => { cancelled = true; };
  }, [billingInfo.barangay, billingInfo.city, billingInfo.province, addressMode]);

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
    setCustomAddressLabel((selectedAddress.label as AddressLabel) || "other");

    setBillingInfo((prev) => ({
      ...prev,
      firstName: addressFirstName || primaryProfileFirstName || prev.firstName,
      lastName: addressLastName || primaryProfileLastName || prev.lastName,
      email: userEmail || prev.email,
      phone:
        toPhilippineE164Phone(selectedAddress.phone || "") ||
        toPhilippineE164Phone(primaryProfilePhone || "") ||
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
    setCustomAddressLabel("other");
    setBillingInfo({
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
    setFieldErrors({});
    const defaultPin = { lat: 14.5995, lng: 120.9842 };
    setCustomPinLocation(defaultPin);
    setCustomFlyTo(defaultPin);
    setPinConfirmed(false);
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
          latitude: customPinLocation.lat,
          longitude: customPinLocation.lng,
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
            <div className="flex items-center w-full mt-6 px-4 md:px-8">
              {["Cart", "Checkout", "Confirmation"].map((step, i) => {
                const isComplete = i < 1;
                const isActive = i === 1;
                return (
                  <React.Fragment key={step}>
                    <div className={`flex items-center gap-2 flex-shrink-0 ${i <= 1 ? "text-primary" : "text-muted-foreground"}`}>
                      <div className="relative">
                        {/* Pulse ring on active step */}
                        {isActive && (
                          <span className="absolute inset-0 rounded-full bg-primary/30 animate-ping" />
                        )}
                        <div className={`relative w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-all duration-300
                          ${isComplete ? "bg-primary text-primary-foreground shadow-md" : ""}
                          ${isActive ? "bg-primary text-primary-foreground shadow-[0_0_12px_3px_rgba(var(--primary-rgb,99,102,241),0.45)]" : ""}
                          ${!isComplete && !isActive ? "bg-muted text-muted-foreground" : ""}
                        `}>
                          {isComplete ? (
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                            </svg>
                          ) : (
                            i + 1
                          )}
                        </div>
                      </div>
                      <span className={`text-sm font-medium hidden sm:inline ${isActive ? "font-semibold" : ""}`}>{step}</span>
                    </div>
                    {i < 2 && (
                      <div className="flex-1 h-0.5 mx-3 relative overflow-hidden rounded-full bg-border">
                        {i < 1 && (
                          <>
                            <div className="absolute inset-0 bg-primary" />
                            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent animate-[shimmer_1.6s_infinite]" style={{ backgroundSize: "200% 100%" }} />
                          </>
                        )}
                      </div>
                    )}
                  </React.Fragment>
                );
              })}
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
                        <div className="space-y-3">
                          {/* Segmented toggle */}
                          <div className="flex rounded-xl border border-border bg-muted/40 p-1 gap-1">
                            <button
                              type="button"
                              onClick={() => switchAddressMode("saved")}
                              className={`flex-1 h-9 flex items-center justify-center gap-1.5 rounded-lg text-xs md:text-sm font-semibold transition-all ${
                                isUsingSavedAddress
                                  ? "bg-primary text-primary-foreground shadow-sm"
                                  : "text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              <MapPin className="w-3.5 h-3.5" />
                              Saved Address
                            </button>
                            <button
                              type="button"
                              onClick={() => switchAddressMode("custom")}
                              className={`flex-1 h-9 flex items-center justify-center gap-1.5 rounded-lg text-xs md:text-sm font-semibold transition-all ${
                                !isUsingSavedAddress
                                  ? "bg-primary text-primary-foreground shadow-sm"
                                  : "text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              <PenLine className="w-3.5 h-3.5" />
                              Custom Address
                            </button>
                          </div>

                          {/* Saved address cards */}
                          {isUsingSavedAddress && (
                            <div className="space-y-2">
                              {savedAddresses.map((address) => {
                                const isSelected = selectedAddressId === address.id;
                                const hasPinned =
                                  address.latitude != null &&
                                  address.longitude != null &&
                                  !(address.latitude === 0 && address.longitude === 0);
                                return (
                                  <button
                                    key={address.id}
                                    type="button"
                                    onClick={() => handleSavedAddressChange({ target: { value: String(address.id) } } as React.ChangeEvent<HTMLSelectElement>)}
                                    className={`w-full text-left rounded-xl border p-3 transition-all ${
                                      isSelected
                                        ? "border-primary bg-primary/5"
                                        : "border-border hover:border-primary/50 hover:bg-muted/30"
                                    }`}
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="flex items-start gap-2 min-w-0">
                                        <MapPin className="w-3.5 h-3.5 mt-0.5 flex-shrink-0 text-muted-foreground" />
                                        <div className="min-w-0">
                                          <div className="flex items-center gap-1.5 flex-wrap">
                                            <span className="text-xs font-semibold text-foreground">{address.label_display}</span>
                                            {address.is_default && (
                                              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-primary/10 text-primary font-medium">Default</span>
                                            )}
                                          </div>
                                          <p className="text-xs text-muted-foreground mt-0.5">{address.recipient_name} · {address.phone}</p>
                                          <p className="text-xs text-muted-foreground truncate">{address.city}, {address.province}</p>
                                        </div>
                                      </div>
                                      <div className={`w-4 h-4 rounded-full border-2 flex-shrink-0 mt-0.5 transition-all ${
                                        isSelected ? "border-primary bg-primary" : "border-border"
                                      }`}>
                                        {isSelected && <div className="w-full h-full rounded-full scale-50 bg-white" />}
                                      </div>
                                    </div>
                                    {isSelected && hasPinned && (
                                      <AddressMiniMap
                                        lat={Number(address.latitude)}
                                        lng={Number(address.longitude)}
                                      />
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}

                      {!isUsingSavedAddress && <div className="grid grid-cols-2 gap-3 md:gap-4">
                      <div>
                        <label htmlFor="checkout-address-label" className="block text-xs md:text-sm font-medium text-foreground mb-1 md:mb-2">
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

                      <div aria-hidden="true"></div>

                      <div>
                        <label htmlFor="checkout-first-name" className="block text-xs md:text-sm font-medium text-foreground mb-1 md:mb-2">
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
                        <label htmlFor="checkout-last-name" className="block text-xs md:text-sm font-medium text-foreground mb-1 md:mb-2">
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
                        <label htmlFor="checkout-email" className="block text-xs md:text-sm font-medium text-foreground mb-1 md:mb-2">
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
                        <label htmlFor="checkout-phone" className="block text-xs md:text-sm font-medium text-foreground mb-1 md:mb-2">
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

                      {/* Province */}
                      <div>
                        <label htmlFor="checkout-province" className="block text-xs md:text-sm font-medium text-foreground mb-1 md:mb-2">
                          Province *
                        </label>
                        <SearchableSelect
                          id="checkout-province"
                          value={billingInfo.province}
                          onChange={(val) => handleInputChange({ target: { name: "province", value: val } } as React.ChangeEvent<HTMLSelectElement>)}
                          disabled={isUsingSavedAddress}
                          placeholder={loadingProvinces ? "Loading provinces..." : "Select Province"}
                          className={FORM_CONTROL_CLASS}
                          options={[
                            ...(shouldIncludeCurrentProvinceOption ? [{ value: billingInfo.province, label: billingInfo.province }] : []),
                            ...provinceOptions.map((p) => ({ value: p.name, label: p.name })),
                          ]}
                        />
                        <div className={HELPER_TEXT_WRAPPER_CLASS}>
                          {fieldErrors.province && (
                            <p className="text-xs text-red-500">{fieldErrors.province}</p>
                          )}
                        </div>
                      </div>

                      {/* City */}
                      <div>
                        <label htmlFor="checkout-city" className="block text-xs md:text-sm font-medium text-foreground mb-1 md:mb-2">
                          City *
                        </label>
                        <SearchableSelect
                          id="checkout-city"
                          value={billingInfo.city}
                          onChange={(val) => handleInputChange({ target: { name: "city", value: val } } as React.ChangeEvent<HTMLSelectElement>)}
                          disabled={!billingInfo.province || isUsingSavedAddress}
                          placeholder={!billingInfo.province ? "Select a province first" : loadingCities ? "Loading cities..." : "Select City / Municipality"}
                          className={FORM_CONTROL_CLASS}
                          options={[
                            ...(shouldIncludeCurrentCityOption ? [{ value: billingInfo.city, label: billingInfo.city }] : []),
                            ...cityOptions.map((c) => ({ value: c.name, label: c.name })),
                          ]}
                        />
                        <div className={HELPER_TEXT_WRAPPER_CLASS}>
                          {fieldErrors.city && (
                            <p className="text-xs text-red-500">{fieldErrors.city}</p>
                          )}
                        </div>
                      </div>

                      {/* Barangay */}
                      <div>
                        <label htmlFor="checkout-barangay" className="block text-xs md:text-sm font-medium text-foreground mb-1 md:mb-2">
                          Barangay *
                        </label>
                        <SearchableSelect
                          id="checkout-barangay"
                          value={billingInfo.barangay}
                          onChange={(val) => handleInputChange({ target: { name: "barangay", value: val } } as React.ChangeEvent<HTMLSelectElement>)}
                          disabled={!billingInfo.city || isUsingSavedAddress}
                          placeholder={!billingInfo.city ? "Select a city first" : loadingBarangays ? "Loading barangays..." : "Select Barangay"}
                          className={FORM_CONTROL_CLASS}
                          options={[
                            ...(shouldIncludeCurrentBarangayOption ? [{ value: billingInfo.barangay, label: billingInfo.barangay }] : []),
                            ...barangayOptions.map((b) => ({ value: b.name, label: b.name })),
                          ]}
                        />
                        <div className={HELPER_TEXT_WRAPPER_CLASS}>
                          {fieldErrors.barangay && (
                            <p className="text-xs text-red-500">{fieldErrors.barangay}</p>
                          )}
                        </div>
                      </div>

                      {/* ZIP Code */}
                      <div>
                        <label htmlFor="checkout-zip" className="block text-xs md:text-sm font-medium text-foreground mb-1 md:mb-2">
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

                      {/* Street Address — full width, last */}
                      <div className="col-span-2">
                        <label htmlFor="checkout-address" className="block text-xs md:text-sm font-medium text-foreground mb-1 md:mb-2">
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
                        <div className="mt-1 min-h-[1.25rem]">
                          {fieldErrors.address && (
                            <p className="text-xs text-red-500">{fieldErrors.address}</p>
                          )}
                        </div>
                      </div>

                      {/* Pin Your Location */}
                      <div className="col-span-2 space-y-2">
                        <label className="text-xs md:text-sm font-medium text-foreground flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-red-500" />
                          Pin Your Location
                        </label>
                        <p className="text-xs text-muted-foreground">Auto-pins based on your address. <span className="font-medium text-foreground">Drag the map</span> to fine-tune the exact location.</p>
                        <div className="relative rounded-xl overflow-hidden border border-border cursor-grab active:cursor-grabbing" style={{ height: 200 }}>
                          <MapContainer
                            center={[customPinLocation.lat, customPinLocation.lng]}
                            zoom={15}
                            style={{ height: "100%", width: "100%" }}
                            scrollWheelZoom
                          >
                            <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                            <FlyToLocation flyTo={customFlyTo} />
                            <MapMoveHandler onChange={setCustomPinLocation} />
                          </MapContainer>
                          {/* Drag hint badge */}
                          <div className="absolute top-2 left-1/2 -translate-x-1/2 pointer-events-none flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-sm text-white text-[10px] font-medium shadow" style={{ zIndex: 1001 }}>
                            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M7 11.5V14m0-2.5v-6a1.5 1.5 0 113 0m-3 6a1.5 1.5 0 00-3 0v2a7.5 7.5 0 0015 0v-5a1.5 1.5 0 00-3 0m-6-3V11m0-5.5v-1a1.5 1.5 0 013 0v1m0 0V11m0-5.5a1.5 1.5 0 013 0V11" /></svg>
                            Drag to adjust
                          </div>
                          {/* Centre crosshair pin */}
                          <div className="absolute inset-0 pointer-events-none flex items-center justify-center" style={{ paddingBottom: 24, zIndex: 1000 }}>
                            <div className="relative flex flex-col items-center">
                              <div className="absolute rounded-full bg-red-400/25 animate-ping" style={{ width: 56, height: 56, top: -8 }} />
                              <div className="relative z-10 flex items-center justify-center rounded-full bg-red-500 shadow-lg" style={{ width: 36, height: 36, border: "3px solid white" }}>
                                <div className="rounded-full bg-white" style={{ width: 10, height: 10 }} />
                              </div>
                              <svg viewBox="0 0 12 16" width="12" height="16" className="relative z-10 -mt-px">
                                <line x1="6" y1="0" x2="6" y2="10" stroke="#ef4444" strokeWidth="2.5" strokeLinecap="round"/>
                                <polyline points="2,6 6,12 10,6" fill="none" stroke="#ef4444" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
                              </svg>
                            </div>
                          </div>
                          {/* Use my location button */}
                          <button
                            type="button"
                            disabled={gettingLocation}
                            onClick={() => {
                              setGettingLocation(true);
                              navigator.geolocation.getCurrentPosition(
                                (pos) => {
                                  const loc = { lat: pos.coords.latitude, lng: pos.coords.longitude };
                                  setCustomPinLocation(loc);
                                  setCustomFlyTo(loc);
                                  setGettingLocation(false);
                                },
                                () => setGettingLocation(false),
                              );
                            }}
                            className="absolute bottom-2 right-2 flex items-center gap-1 px-2 py-1 rounded-lg bg-white/90 dark:bg-gray-900/90 backdrop-blur-sm border border-border shadow text-xs font-medium text-foreground hover:bg-white transition-all disabled:opacity-60"
                          >
                            {gettingLocation ? <Loader2 className="w-3 h-3 animate-spin" /> : <Navigation className="w-3 h-3" />}
                            {gettingLocation ? "Locating..." : "Use my location"}
                          </button>
                        </div>
                        <p className="text-[10px] text-muted-foreground">📍 {customPinLocation.lat.toFixed(6)}, {customPinLocation.lng.toFixed(6)}</p>
                        <label className={`flex items-start gap-2.5 p-3 rounded-xl border-2 cursor-pointer transition-colors ${pinConfirmed ? "border-green-500 bg-green-50 dark:bg-green-950/30" : "border-border bg-card"}`}>
                          <input
                            type="checkbox"
                            checked={pinConfirmed}
                            onChange={(e) => {
                              setPinConfirmed(e.target.checked);
                              if (e.target.checked) {
                                setTimeout(() => {
                                  if (orderSummaryRef.current) {
                                    const y = orderSummaryRef.current.getBoundingClientRect().top + window.scrollY - 280;
                                    window.scrollTo({ top: y, behavior: "smooth" });
                                  }
                                }, 100);
                              }
                            }}
                            className="mt-0.5 w-4 h-4 accent-green-500 cursor-pointer"
                          />
                          <span className="text-xs md:text-sm font-medium text-foreground">
                            I confirm the pin is placed at my correct address location.
                          </span>
                        </label>
                      </div>
                      </div>}
                    </div>
                  )}
                </div>

                {/* Payment Method — PayMongo */}
                <div className="bg-card border border-border rounded-2xl p-4">
                  <h2 className="text-base font-bold text-foreground mb-3">
                    Payment Method
                  </h2>

                  <div className="flex items-start gap-3 p-3 rounded-xl border border-primary/30 bg-primary/5">
                    <ShieldCheck className="w-5 h-5 text-primary flex-shrink-0 mt-0.5" />
                    <div className="space-y-1.5 min-w-0">
                      <p className="text-sm font-semibold text-foreground">
                        Secure Online Payment via PayMongo
                      </p>
                      <p className="text-xs text-muted-foreground">
                        You&apos;ll be redirected to PayMongo&apos;s secure page to pay using:
                      </p>
                      <div className="flex flex-wrap gap-1.5 mt-1">
                        {["GCash", "Maya", "GrabPay", "Visa / Mastercard", "BPI", "UnionBank"].map((method) => (
                          <span
                            key={method}
                            className="px-2 py-0.5 rounded-full bg-background border border-border text-xs font-medium text-foreground whitespace-nowrap"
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
            <div ref={orderSummaryRef} className="lg:col-span-1">
              <div className="bg-card border border-border rounded-2xl p-4 sticky top-8">
                <h2 className="text-base font-bold text-foreground mb-3">
                  Order Summary
                </h2>

                {/* Cart Items */}
                <div className="space-y-3 mb-4">
                  {checkoutItems.map((item) => (
                    <div key={item.id} className="flex gap-2.5">
                      <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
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
                <div className="space-y-2 mb-4">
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
                  <div className="border-t border-border pt-2">
                    <div className="flex justify-between">
                      <span className="text-sm font-bold">Total</span>
                      <span className="text-base font-bold text-primary">
                        ₱{total.toFixed(2)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Place Order Button */}
                <button
                  type="button"
                  disabled={isProcessing || checkoutItems.length === 0 || (!isUsingSavedAddress && !pinConfirmed)}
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
