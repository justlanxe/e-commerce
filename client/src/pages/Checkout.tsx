import React, { useState, useEffect, useMemo, useRef } from "react";
import { MapContainer, TileLayer, Marker, useMap, useMapEvent } from "react-leaflet";
import L from "leaflet";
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
import VoucherPicker from "../components/VoucherPicker";
import { apiService } from "../services/api";
import type { CouponPreview } from "../services/api";
import Footer from "../components/Footer";
import { useCart } from "../context/CartContext";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useUserProfile } from "../hooks/useUserProfile";
import { useAddresses, useCreateAddress } from "../hooks/useAddresses";
import { useCreateOrder } from "../hooks/useOrders";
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

const redPinIcon = L.divIcon({
  html: `<div style="display:flex;flex-direction:column;align-items:center;width:48px">
    <div style="background:#0f172a;color:#fff;font-size:11px;font-weight:700;padding:3px 10px;border-radius:20px;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,0.35);letter-spacing:0.02em">You</div>
    <div style="width:2px;height:10px;background:#0f172a;border-radius:1px"></div>
    <div style="width:6px;height:6px;border-radius:50%;background:#0f172a;box-shadow:0 0 0 2px white"></div>
  </div>`,
  className: "",
  iconSize: [48, 44],
  iconAnchor: [24, 44],
});

function AddressMiniMap({ lat, lng }: { lat: number; lng: number }) {
  const mapRef = React.useRef<L.Map | null>(null);
  return (
    <div className="relative z-0 mt-2 rounded-lg overflow-hidden border border-border" style={{ height: 148, isolation: "isolate" }}>
      <MapContainer
        ref={mapRef}
        center={[lat, lng]}
        zoom={16}
        style={{ height: "100%", width: "100%" }}
        scrollWheelZoom={true}
        touchZoom={true}
        zoomControl={false}
        attributionControl={false}
      >
        <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <Marker position={[lat, lng]} icon={redPinIcon} />
      </MapContainer>
      {/* Go to pin button — outside MapContainer so it sits above the map */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          mapRef.current?.flyTo([lat, lng], 16, { duration: 0.8 });
        }}
        className="absolute bottom-2 right-2 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/90 dark:bg-gray-900/90 backdrop-blur-sm border border-border shadow text-xs font-semibold text-foreground hover:bg-white transition-all"
        style={{ zIndex: 500 }}
      >
        <MapPin className="w-3 h-3 text-primary" />
        Go to pin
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
  const [addressMode, setAddressMode] = useState<AddressMode>("custom");
  const [customAddressLabel, setCustomAddressLabel] = useState<AddressLabel>("other");
  const [isProcessing, setIsProcessing] = useState(false);

  const profileQuery = useUserProfile({ enabled: !!userId });
  const addressesQuery = useAddresses({ enabled: !!userId });
  const profile = profileQuery.data as
    | { phone_number?: string; user?: { first_name?: string; last_name?: string } }
    | undefined;
  const savedAddresses = useMemo(() => addressesQuery.data ?? [], [addressesQuery.data]);
  const addressLoading = profileQuery.isLoading || addressesQuery.isLoading;
  const fromDisplayName = useMemo(
    () => splitFullName(user?.displayName || ""),
    [user?.displayName],
  );
  const primaryProfileFirstName = useMemo(
    () => String(profile?.user?.first_name || "").trim() || fromDisplayName.firstName,
    [profile?.user?.first_name, fromDisplayName.firstName],
  );
  const primaryProfileLastName = useMemo(
    () => String(profile?.user?.last_name || "").trim() || fromDisplayName.lastName,
    [profile?.user?.last_name, fromDisplayName.lastName],
  );
  const primaryProfilePhone = useMemo(
    () => toPhilippineE164Phone(profile?.phone_number || ""),
    [profile?.phone_number],
  );
  const createAddressMutation = useCreateAddress();
  const createOrderMutation = useCreateOrder();
  const [appliedCoupon, setAppliedCoupon] = useState<CouponPreview | null>(null);
  // Set when the shopper removes the auto-applied coupon, so it is not simply
  // re-fetched and re-applied against their wishes.
  const [declinedAutoCoupon, setDeclinedAutoCoupon] = useState(false);
  const [summaryExpanded, setSummaryExpanded] = useState(false);
  const [showPayConfirm, setShowPayConfirm] = useState(false);

  useEffect(() => {
    if (showPayConfirm) {
      const scrollY = window.scrollY;
      document.body.style.overflow = "hidden";
      document.body.style.position = "fixed";
      document.body.style.top = `-${scrollY}px`;
      document.body.style.width = "100%";
      document.documentElement.style.overflow = "hidden";
    } else {
      const top = document.body.style.top;
      document.body.style.overflow = "";
      document.body.style.position = "";
      document.body.style.top = "";
      document.body.style.width = "";
      document.documentElement.style.overflow = "";
      if (top) {
        window.scrollTo(0, parseInt(top || "0", 10) * -1);
      }
    }
    return () => {
      document.body.style.overflow = "";
      document.body.style.position = "";
      document.body.style.top = "";
      document.body.style.width = "";
      document.documentElement.style.overflow = "";
    };
  }, [showPayConfirm]);

  const orderPlacedRef = useRef(false);
  const cartRefreshedRef = useRef(false);

  // Save scroll position continuously
  useEffect(() => {
    const SCROLL_KEY = "checkout-scroll-y";
    const onScroll = () => sessionStorage.setItem(SCROLL_KEY, String(window.scrollY));
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Restore scroll position only after async data has finished loading
  const scrollRestoredRef = useRef(false);
  useEffect(() => {
    if (addressLoading || scrollRestoredRef.current) return;
    const saved = sessionStorage.getItem("checkout-scroll-y");
    if (saved) {
      scrollRestoredRef.current = true;
      requestAnimationFrame(() => {
        window.scrollTo({ top: parseInt(saved, 10), behavior: "instant" as ScrollBehavior });
      });
    }
  }, [addressLoading]);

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
  const initialLoadDoneRef = useRef(false);
  useEffect(() => {
    if (!userId) {
      return;
    }
    if (profileQuery.isLoading || addressesQuery.isLoading) {
      return;
    }
    if (initialLoadDoneRef.current) {
      return;
    }
    initialLoadDoneRef.current = true;

    const defaultAddr = savedAddresses.find((a) => a.is_default) || savedAddresses[0];

    if (defaultAddr) {
      const nameParts = defaultAddr.recipient_name.trim().split(/\s+/);
      const addressFirstName = nameParts[0] || "";
      const addressLastName = nameParts.slice(1).join(" ") || "";

      setAddressMode("saved");
      setSelectedAddressId(defaultAddr.id);
      setBillingInfo((prev) => ({
        ...prev,
        firstName: primaryProfileFirstName || addressFirstName || prev.firstName,
        lastName: primaryProfileLastName || addressLastName || prev.lastName,
        email: userEmail || prev.email,
        phone:
          toPhilippineE164Phone(primaryProfilePhone || "") ||
          toPhilippineE164Phone(defaultAddr.phone || "") ||
          prev.phone,
        address: defaultAddr.street_address || prev.address,
        barangay: defaultAddr.barangay || prev.barangay,
        city: defaultAddr.city || prev.city,
        province: defaultAddr.province || defaultAddr.region || prev.province,
        zipCode: defaultAddr.postal_code || prev.zipCode,
        country: defaultAddr.country || "Philippines",
      }));
    } else {
      setBillingInfo((prev) => ({
        ...prev,
        firstName: primaryProfileFirstName || prev.firstName,
        lastName: primaryProfileLastName || prev.lastName,
        email: userEmail || prev.email,
        phone: toPhilippineE164Phone(primaryProfilePhone || "") || prev.phone,
      }));
    }
  }, [
    profileQuery.data,
    addressesQuery.data,
    profileQuery.isLoading,
    addressesQuery.isLoading,
    userId,
    userEmail,
    primaryProfileFirstName,
    primaryProfileLastName,
    primaryProfilePhone,
    savedAddresses,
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
  }, [billingInfo.barangay, billingInfo.city, billingInfo.province, addressMode]); // eslint-disable-line react-hooks/exhaustive-deps -- watch individual billingInfo props, not the object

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

  const checkoutItemIds = checkoutItems
    .map((item) => item.backendId)
    .filter((id): id is number => typeof id === "number");
  const checkoutItemsKey = checkoutItemIds.join(",");

  // Pull in the coupon the server would apply on its own, so the shopper sees
  // the same discount here that the product cards advertised. Skipped once a
  // code has been entered manually or the automatic one was removed.
  useEffect(() => {
    if (declinedAutoCoupon) return;
    if (appliedCoupon && !appliedCoupon.autoApplied) return;
    if (checkoutItemIds.length === 0) return;

    let cancelled = false;
    apiService
      .getAutoCoupon(checkoutItemIds)
      .then((coupon) => {
        if (!cancelled) setAppliedCoupon(coupon);
      })
      .catch(() => {
        // A failed lookup just means no discount is previewed; checkout still
        // applies the coupon server-side.
      });
    return () => {
      cancelled = true;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the item id list, not the array identity
  }, [checkoutItemsKey, declinedAutoCoupon, appliedCoupon?.autoApplied]);
  // Advisory only — the server recomputes the discount from the code at
  // checkout, so this figure never decides what is charged.
  const discount = appliedCoupon?.discount_amount ?? 0;
  const total = Math.max(subtotal - discount, 0) + shipping;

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
          recipient_name: `${billingInfo.firstName} ${billingInfo.lastName}`.trim(),
          phone: normalizedPhone,
          street_address: billingInfo.address.trim(),
          barangay: billingInfo.barangay,
          city: billingInfo.city,
          province: billingInfo.province,
          region: selectedProvinceOption.regionName || selectedProvinceOption.name,
          postal_code: billingInfo.zipCode.trim(),
          country: billingInfo.country,
          region_code: selectedProvinceOption.regionCode,
          province_code: selectedProvinceOption.isNcr
            ? ""
            : selectedProvinceOption.code,
          city_code: selectedCityOption?.code || "",
          barangay_code: selectedBarangayOption?.code || "",
          is_default: false,
          notes: "",
          latitude: parseFloat(customPinLocation.lat.toFixed(6)),
          longitude: parseFloat(customPinLocation.lng.toFixed(6)),
          };

          const newAddress = await createAddressMutation.mutateAsync(addressPayload);
        addressIdForOrder = newAddress.id;
      }

      const order = await createOrderMutation.mutateAsync({
        address_id: addressIdForOrder,
        customer_notes: "",
        cart_item_ids: checkoutItems
          .map((item) => item.backendId)
          .filter((id): id is number => typeof id === "number"),
        // Only the code travels; the server derives the discount itself.
        // A manually entered code is sent explicitly; otherwise the server
        // resolves the best advertised coupon unless the shopper declined.
        ...(appliedCoupon && !appliedCoupon.autoApplied
          ? { coupon_code: appliedCoupon.code }
          : {}),
        apply_best_coupon: !declinedAutoCoupon,
      });

      // Prevent the empty-cart redirect from firing after clearCart
      orderPlacedRef.current = true;

      await refreshCart();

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
        order.has_preorder_items ? "Pre-order Placed Successfully!" : "Order placed successfully!",
        "success",
        3000,
        `Order ${order.order_number}`,
      );
      navigate(order.has_preorder_items ? "/dashboard?tab=preorders" : "/dashboard?tab=orders");
    } catch (err: unknown) {
      console.error("[Checkout] Order error:", err);
      const error = err as {
        response?: { data?: { error?: string; detail?: string; [key: string]: unknown } };
        message?: string;
      };

      let message = "Payment failed. Please try again.";

      if (error?.response?.data) {
        const data = error.response.data;
        // The server rejected the coupon (expired, limit reached, cart
        // changed). Drop it so the totals stop showing a discount the order
        // will not get, and the customer can try another code.
        if (typeof data === "object" && data !== null && data.field === "coupon_code") {
          setAppliedCoupon(null);
        }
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
          <div className="max-w-7xl mx-auto px-4 md:px-10 py-4 md:py-12 relative z-10">
            <Link
              to="/cart"
              className="inline-flex items-center gap-2 text-muted-foreground hover:text-primary transition-colors mb-3"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Cart
            </Link>
            <h1 className="text-2xl md:text-4xl font-bold text-foreground">
              Checkout
            </h1>
            <p className="text-muted-foreground mt-0.5 text-sm md:text-base">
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

        <div className="max-w-7xl mx-auto px-4 md:px-10 py-4 md:py-12 pb-28 md:pb-12">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Billing & Payment Form */}
            <div className="lg:col-span-2">
              <form onSubmit={handleSubmit} className="space-y-8">
                {/* Billing Information */}
                <div className="bg-card border border-border rounded-2xl overflow-hidden">
                  <div className="px-4 md:px-6 py-4 border-b border-border">
                    <h2 className="text-base md:text-lg font-bold text-foreground tracking-tight">Billing Information</h2>
                    <p className="text-xs text-muted-foreground mt-0.5">Where should we send your order?</p>
                  </div>
                  <div className="p-4 md:p-6">

                  {addressLoading ? (
                    <div className="flex items-center justify-center py-8 gap-2 text-muted-foreground">
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>Loading your saved address...</span>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {savedAddresses.length > 0 && (
                        <div className="space-y-4">
                          {/* Tab toggle */}
                          <div className="flex border-b border-border">
                            <button
                              type="button"
                              onClick={() => switchAddressMode("saved")}
                              className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-all -mb-px ${
                                isUsingSavedAddress
                                  ? "border-primary text-primary"
                                  : "border-transparent text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              <MapPin className="w-3.5 h-3.5" />
                              Saved Address
                            </button>
                            <button
                              type="button"
                              onClick={() => switchAddressMode("custom")}
                              className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-all -mb-px ${
                                !isUsingSavedAddress
                                  ? "border-primary text-primary"
                                  : "border-transparent text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              <PenLine className="w-3.5 h-3.5" />
                              Custom Address
                            </button>
                          </div>

                          {/* Saved address cards */}
                          {isUsingSavedAddress && (
                            <div className="space-y-2.5">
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
                                    className={`w-full text-left rounded-2xl border-2 p-4 transition-all ${
                                      isSelected
                                        ? "border-primary bg-primary/5"
                                        : "border-border bg-card hover:border-primary/40 hover:bg-muted/20"
                                    }`}
                                  >
                                    <div className="flex items-start justify-between gap-3">
                                      <div className="flex items-start gap-3 min-w-0">
                                        <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 ${
                                          isSelected ? "bg-primary/10" : "bg-muted"
                                        }`}>
                                          <MapPin className={`w-4 h-4 ${isSelected ? "text-primary" : "text-muted-foreground"}`} />
                                        </div>
                                        <div className="min-w-0">
                                          <div className="flex items-center gap-2 flex-wrap mb-0.5">
                                            <span className="text-sm font-semibold text-foreground">{address.label_display}</span>
                                            {address.is_default && (
                                              <span className="text-[10px] px-2 py-0.5 rounded-full border border-primary/30 bg-primary/10 text-primary font-semibold tracking-wide uppercase">Default</span>
                                            )}
                                          </div>
                                          <p className="text-xs font-medium text-foreground/80">{address.recipient_name} · {address.phone}</p>
                                          <p className="text-xs text-muted-foreground mt-0.5">{address.city}, {address.province}</p>
                                        </div>
                                      </div>
                                      {/* Radio indicator */}
                                      <div className={`w-5 h-5 rounded-full border-2 flex-shrink-0 flex items-center justify-center transition-all ${
                                        isSelected ? "border-primary bg-primary" : "border-border"
                                      }`}>
                                        {isSelected && (
                                          <svg className="w-2.5 h-2.5 text-primary-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                                          </svg>
                                        )}
                                      </div>
                                    </div>
                                    {isSelected && hasPinned && (
                                      <div className="mt-3">
                                        <AddressMiniMap
                                          lat={Number(address.latitude)}
                                          lng={Number(address.longitude)}
                                        />
                                      </div>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}

                      {!isUsingSavedAddress && <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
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

                      <div aria-hidden="true" className="hidden sm:block"></div>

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
                        <div className="relative z-0 rounded-xl overflow-hidden border border-border cursor-grab active:cursor-grabbing" style={{ height: 200 }}>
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
                            style={{ zIndex: 1001 }}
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
              <div className="bg-card border border-border rounded-2xl overflow-hidden sticky top-20 shadow-sm">
                {/* Header */}
                <div className="px-5 py-4 border-b border-border flex items-center justify-between">
                  <h2 className="text-base font-bold text-foreground tracking-tight">Order Summary</h2>
                  <span className="text-xs font-medium text-muted-foreground bg-muted px-2.5 py-1 rounded-full">
                    {checkoutItems.length} {checkoutItems.length === 1 ? "item" : "items"}
                  </span>
                </div>

                {/* Cart Items */}
                <div className="px-5 py-4 space-y-4">
                  {checkoutItems.map((item) => (
                    <div key={item.id} className="flex gap-3">
                      <div className="w-14 h-14 rounded-xl overflow-hidden bg-muted border border-border flex-shrink-0">
                        {item.image ? (
                          <img src={item.image} alt={item.name} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <svg className="w-5 h-5 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M20 7l-8-4-8 4m16 0v10l-8 4m0-10L4 7m8 4v10"/></svg>
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-foreground leading-snug line-clamp-2">{item.name}</p>
                        {item.variant && (
                          <p className="text-xs text-muted-foreground mt-0.5">{item.variant}</p>
                        )}
                        {item.isPersonalized && (
                          <span className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 text-[10px] font-medium">
                            ✦ Personalized
                          </span>
                        )}
                        {item.isPreorder && (
                          <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 text-[10px] font-medium">
                            Pre-order
                          </span>
                        )}
                        {item.designName && (
                          <p className="text-[11px] text-muted-foreground mt-1 truncate">Design: {item.designName}</p>
                        )}
                        {item.isPreorder && (
                          <p className="text-[11px] text-amber-700 dark:text-amber-300 mt-1">
                            {item.preorderMessage || "This item will ship once stock becomes available."}
                          </p>
                        )}
                        <p className="text-sm font-semibold text-foreground mt-1.5">
                          ₱{(item.price * item.quantity).toFixed(2)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Order Totals */}
                <div className="px-5 py-4 bg-muted/30 border-t border-border space-y-2.5">
                  {hasPreorderItems && (
                    <div className="rounded-lg border border-amber-300/60 bg-amber-50/60 dark:bg-amber-900/10 p-3 mb-1">
                      <p className="text-xs font-medium text-amber-800 dark:text-amber-300">
                        Split fulfillment: {inStockUnits} in-stock unit(s), {preorderUnits} pre-order unit(s)
                      </p>
                    </div>
                  )}
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Subtotal</span>
                    <span className="font-medium text-foreground">₱{subtotal.toFixed(2)}</span>
                  </div>
                  {hasPreorderItems && (
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Pre-order Items</span>
                      <span className="font-medium text-amber-700 dark:text-amber-300">{preorderUnits}</span>
                    </div>
                  )}
                  {discount > 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">
                        Discount{appliedCoupon ? ` · ${appliedCoupon.code}` : ""}
                        {appliedCoupon?.autoApplied && (
                          <span className="ml-1 text-xs opacity-75">(applied automatically)</span>
                        )}
                      </span>
                      <span className="font-medium text-green-600">-₱{discount.toFixed(2)}</span>
                    </div>
                  )}
                  {/* Not "FREE": delivery is booked with a third-party courier
                      and the fee is settled directly with the rider. Saying FREE
                      here would be a promise we break at the customer's door. */}
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Delivery</span>
                    <span className="font-medium">
                      {shipping === 0 ? (
                        <span className="text-muted-foreground">Paid on delivery</span>
                      ) : (
                        `₱${shipping.toFixed(2)}`
                      )}
                    </span>
                  </div>
                  {shipping === 0 && (
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      We book a courier for you after payment. The delivery fee is
                      paid directly to the rider on arrival and is not part of the
                      total below.
                    </p>
                  )}
                  <div className="pt-1">
                    <VoucherPicker
                      cartItemIds={checkoutItemIds}
                      applied={appliedCoupon}
                      onApplied={(coupon) => {
                        setAppliedCoupon(coupon);
                        // Clearing it is a deliberate opt-out; picking another
                        // replaces the automatic one.
                        setDeclinedAutoCoupon(coupon === null);
                      }}
                      disabled={isProcessing}
                    />
                  </div>
                  <div className="border-t border-border pt-3 flex justify-between items-center">
                    <span className="text-sm font-bold text-foreground">Total</span>
                    <span className="text-lg font-bold text-primary">₱{total.toFixed(2)}</span>
                  </div>
                </div>

                {/* Place Order Button — desktop only; mobile uses sticky bottom bar */}
                <div className="hidden md:block px-5 pb-5 pt-1">
                  <button
                    type="button"
                    disabled={isProcessing || checkoutItems.length === 0 || (!isUsingSavedAddress && !pinConfirmed)}
                    onClick={() => setShowPayConfirm(true)}
                    className="w-full h-12 rounded-full bg-primary text-primary-foreground text-sm font-bold hover:brightness-95 hover:scale-[1.02] transition-all disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 flex items-center justify-center gap-2 mb-3"
                  >
                    {isProcessing ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                        Processing...
                      </>
                    ) : (
                      `Proceed to Payment · ₱${total.toFixed(2)}`
                    )}
                  </button>
                  <p className="text-xs text-muted-foreground text-center">
                    By placing your order, you agree to our{" "}
                    <span className="underline underline-offset-2 cursor-pointer">Terms of Service</span>{" "}
                    and{" "}
                    <span className="underline underline-offset-2 cursor-pointer">Privacy Policy</span>.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Mobile sticky order summary + CTA */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-background border-t border-border shadow-xl">
        {/* Expandable order summary panel */}
        {summaryExpanded && (
          <div className="px-4 pt-4 pb-2 max-h-[55vh] overflow-y-auto">
            <p className="text-sm font-bold text-foreground mb-3">Order Summary</p>
            <div className="space-y-3 mb-3">
              {checkoutItems.map((item) => (
                <div key={item.id} className="flex gap-2.5">
                  <div className="w-12 h-12 rounded-lg bg-muted flex items-center justify-center flex-shrink-0 overflow-hidden border border-border">
                    {item.image ? (
                      <img src={item.image} alt={item.name} className="w-full h-full object-cover rounded-lg" />
                    ) : (
                      <svg className="w-4 h-4 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M20 7l-8-4-8 4m16 0v10l-8 4m0-10L4 7m8 4v10"/></svg>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">{item.name}</p>
                    {item.variant && <p className="text-xs text-muted-foreground">{item.variant}</p>}
                    <div className="flex items-center justify-between mt-0.5">
                      <span className="text-xs text-muted-foreground">Qty: {item.quantity}</span>
                      <span className="text-sm font-semibold">₱{(item.price * item.quantity).toFixed(2)}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div className="border-t border-border pt-3 space-y-1.5">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="font-medium">₱{subtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Delivery</span>
                <span className="font-medium">
                  {shipping === 0 ? (
                    <span className="text-muted-foreground">Paid on delivery</span>
                  ) : (
                    `₱${shipping.toFixed(2)}`
                  )}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Total row + CTA */}
        <div className="px-4 py-3 flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSummaryExpanded((v) => !v)}
            className="flex-1 min-w-0 text-left"
          >
            <p className="text-xs text-muted-foreground flex items-center gap-1">
              {summaryExpanded ? "Hide" : "Order Summary"}
              <svg className={`w-3 h-3 transition-transform ${summaryExpanded ? "rotate-180" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" /></svg>
            </p>
            <p className="text-base font-bold text-foreground">₱{total.toFixed(2)}</p>
          </button>
          <button
            type="button"
            disabled={isProcessing || checkoutItems.length === 0 || (!isUsingSavedAddress && !pinConfirmed)}
            onClick={() => setShowPayConfirm(true)}
            className="h-11 px-5 rounded-full bg-primary text-primary-foreground text-sm font-bold hover:brightness-95 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 flex-shrink-0"
          >
            {isProcessing ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Processing...
              </>
            ) : (
              "Proceed to Payment"
            )}
          </button>
        </div>
        <p className="text-[10px] text-muted-foreground text-center px-4 pb-2 pt-1">
          By placing your order, you agree to our{" "}
          <span className="underline underline-offset-2">Terms of Service</span>{" "}
          and{" "}
          <span className="underline underline-offset-2">Privacy Policy</span>.
        </p>
      </div>

      {/* Billing address confirmation modal */}
      {showPayConfirm && (
        <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setShowPayConfirm(false)} />
          <div className="relative w-full sm:max-w-md bg-card border border-border rounded-t-3xl sm:rounded-2xl shadow-2xl p-6 mx-0 sm:mx-4 z-10">
            <div className="flex items-start gap-3 mb-5">
              <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                <MapPin className="w-5 h-5 text-primary" />
              </div>
              <div>
                <h3 className="text-base font-bold text-foreground">Confirm Billing Address</h3>
                <p className="text-xs text-muted-foreground mt-0.5">Please verify your delivery details before proceeding.</p>
              </div>
            </div>

            <div className="bg-muted/40 border border-border rounded-xl p-4 mb-5 space-y-1.5">
              {isUsingSavedAddress && selectedAddressId ? (() => {
                const addr = savedAddresses.find(a => a.id === selectedAddressId);
                if (!addr) return null;
                return (
                  <>
                    <p className="text-xs text-muted-foreground uppercase tracking-wide font-semibold mb-2">{addr.label_display}</p>
                    <p className="text-sm font-semibold text-foreground">{addr.recipient_name}</p>
                    <p className="text-sm text-muted-foreground">{addr.phone}</p>
                    <p className="text-sm text-muted-foreground">{addr.street_address}</p>
                    <p className="text-sm text-muted-foreground">{addr.barangay && `${addr.barangay}, `}{addr.city}, {addr.province} {addr.postal_code}</p>
                  </>
                );
              })() : (
                <>
                  <p className="text-sm font-semibold text-foreground">{billingInfo.firstName} {billingInfo.lastName}</p>
                  <p className="text-sm text-muted-foreground">{billingInfo.phone}</p>
                  <p className="text-sm text-muted-foreground">{billingInfo.address}</p>
                  <p className="text-sm text-muted-foreground">{billingInfo.barangay && `${billingInfo.barangay}, `}{billingInfo.city}, {billingInfo.province} {billingInfo.zipCode}</p>
                </>
              )}
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setShowPayConfirm(false)}
                className="flex-1 h-11 rounded-full border border-border text-sm font-semibold text-foreground hover:bg-muted transition-all"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => { setShowPayConfirm(false); handleSubmit(new MouseEvent("click") as unknown as React.MouseEvent); }}
                className="flex-1 h-11 rounded-full bg-primary text-primary-foreground text-sm font-bold hover:brightness-95 transition-all flex items-center justify-center gap-2"
              >
                {isProcessing ? (
                  <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />Processing...</>
                ) : (
                  "Confirm & Pay"
                )}
              </button>
            </div>
            <p className="text-[11px] text-muted-foreground text-center mt-4">
              By placing your order, you agree to our{" "}
              <span className="underline underline-offset-2 cursor-pointer">Terms of Service</span>{" "}
              and{" "}
              <span className="underline underline-offset-2 cursor-pointer">Privacy Policy</span>.
            </p>
          </div>
        </div>
      )}

      <div className="hidden md:block"><Footer /></div>
    </div>
  );
};

export default Checkout;
