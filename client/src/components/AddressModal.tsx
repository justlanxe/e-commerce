import { useState, useEffect, useRef, useCallback } from "react";
import { X, MapPin, Loader2, ChevronDown, Navigation } from "lucide-react";
import { MapContainer, TileLayer, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";

type LatLng = { lat: number; lng: number };
type FlyTo = LatLng & { zoom?: number };

function FlyToLocation({ flyTo }: { flyTo: FlyTo | null }) {
  const map = useMap();
  useEffect(() => {
    if (!flyTo) return;
    try {
      map.flyTo([flyTo.lat, flyTo.lng], flyTo.zoom ?? 17, { duration: 1 });
    } catch {
      // map may be unmounting
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flyTo]); // intentionally omit map — it never changes after mount
  return null;
}

function MapMoveHandler({ onChange }: { onChange: (pos: LatLng) => void }) {
  const map = useMap();
  const onChangeRef = useRef(onChange);
  
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]); // keep ref up-to-date without re-adding the listener

  useEffect(() => {
    const handleMoveEnd = () => {
      try {
        const center = map.getCenter();
        onChangeRef.current({ lat: center.lat, lng: center.lng });
      } catch {
        // map may be unmounting
      }
    };
    map.on("moveend", handleMoveEnd);
    return () => {
      map.off("moveend", handleMoveEnd);
    };
  }, [map]); // stable — only re-runs if map instance changes
  return null;
}

import {
  getRegions,
  getProvinces,
  getCitiesMunicipalities,
  getCitiesByRegion,
  getBarangays,
  isNCR,
  type PsgcRegion,
  type PsgcProvince,
  type PsgcCityMunicipality,
  type PsgcBarangay,
} from "../services/psgc";
import type { UserAddress, UserAddressInput } from "../services/api";

interface AddressModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: UserAddressInput) => Promise<void>;
  editingAddress: UserAddress | null;
}

export default function AddressModal({
  isOpen,
  onClose,
  editingAddress,
  onSave,
}: AddressModalProps) {
  const extractLocalPhoneDigits = (value: string) => {
    const digitsOnly = value.replace(/\D/g, "");
    let localDigits = digitsOnly;

    if (localDigits.startsWith("63")) {
      localDigits = localDigits.slice(2);
    }
    if (localDigits.startsWith("0")) {
      localDigits = localDigits.slice(1);
    }

    return localDigits.slice(0, 10);
  };

  const toE164Phone = (value: string) => {
    const localDigits = extractLocalPhoneDigits(value);
    return localDigits ? `+63${localDigits}` : "";
  };

  const formatPhoneDisplay = (value: string) => {
    const localDigits = extractLocalPhoneDigits(value);
    if (!localDigits) return "+63";

    const part1 = localDigits.slice(0, 3);
    const part2 = localDigits.slice(3, 7);
    const part3 = localDigits.slice(7, 10);

    let formatted = `+63 ${part1}`;
    if (part2) formatted += ` ${part2}`;
    if (part3) formatted += ` ${part3}`;

    return formatted;
  };

  const isValidPhoneInput = (value: string) =>
    extractLocalPhoneDigits(value).length === 10;

  const [formData, setFormData] = useState<UserAddressInput>({
    label: "home",
    recipient_name: "",
    phone: "",
    street_address: "",
    barangay: "",
    city: "",
    province: "",
    region: "",
    postal_code: "",
    country: "Philippines",
    region_code: "",
    province_code: "",
    city_code: "",
    barangay_code: "",
    is_default: false,
    notes: "",
  });

  const [regions, setRegions] = useState<PsgcRegion[]>([]);
  const [provinces, setProvinces] = useState<PsgcProvince[]>([]);
  const [cities, setCities] = useState<PsgcCityMunicipality[]>([]);
  const [barangays, setBarangays] = useState<PsgcBarangay[]>([]);

  const [loadingRegions, setLoadingRegions] = useState(false);
  const [loadingProvinces, setLoadingProvinces] = useState(false);
  const [loadingCities, setLoadingCities] = useState(false);
  const [, setLoadingBarangays] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [pinLocation, setPinLocation] = useState<LatLng>({ lat: 14.5995, lng: 120.9842 });
  const [flyTo, setFlyTo] = useState<FlyTo | null>(null);
  const [gettingLocation, setGettingLocation] = useState(false);
  const [pinConfirmed, setPinConfirmed] = useState(false);
  const [isPinEditable, setIsPinEditable] = useState(false);

  const formRef = useRef<HTMLFormElement>(null);
  const phoneInputRef = useRef<HTMLInputElement>(null);

  // Load regions on mount
  useEffect(() => {
    if (isOpen) {
      setLoadingRegions(true);
      getRegions()
        .then((data) => setRegions(data))
        .catch(console.error)
        .finally(() => setLoadingRegions(false));
    }
  }, [isOpen]);

  // Populate form when editing
  useEffect(() => {
    if (isOpen && editingAddress) {
      setSubmitAttempted(false);
      setFormData({
        label: editingAddress.label,
        recipient_name: editingAddress.recipient_name,
        phone: toE164Phone(editingAddress.phone),
        street_address: editingAddress.street_address,
        barangay: editingAddress.barangay,
        city: editingAddress.city,
        province: editingAddress.province,
        region: editingAddress.region,
        postal_code: editingAddress.postal_code,
        country: editingAddress.country,
        region_code: editingAddress.region_code,
        province_code: editingAddress.province_code,
        city_code: editingAddress.city_code,
        barangay_code: editingAddress.barangay_code,
        is_default: editingAddress.is_default,
        notes: editingAddress.notes || "",
      });

      // Restore saved pin location (or fall back to geocode)
      if (editingAddress.latitude != null && editingAddress.longitude != null) {
        const saved = {
          lat: Number(editingAddress.latitude),
          lng: Number(editingAddress.longitude),
        };
        setPinLocation(saved);
        setFlyTo(saved);
        setPinConfirmed(true);
      } else {
        setPinLocation({ lat: 14.5995, lng: 120.9842 });
        setPinConfirmed(false);
      }
      setIsPinEditable(false);

      // Load provinces if region code exists
      if (editingAddress.region_code && !isNCR(editingAddress.region_code)) {
        setLoadingProvinces(true);
        getProvinces(editingAddress.region_code)
          .then((data) => setProvinces(data))
          .catch(console.error)
          .finally(() => setLoadingProvinces(false));
      }

      // Load cities
      if (editingAddress.province_code) {
        setLoadingCities(true);
        getCitiesMunicipalities(editingAddress.province_code)
          .then((data) => setCities(data))
          .catch(console.error)
          .finally(() => setLoadingCities(false));
      } else if (
        editingAddress.region_code &&
        isNCR(editingAddress.region_code)
      ) {
        setLoadingCities(true);
        getCitiesByRegion(editingAddress.region_code)
          .then((data) => setCities(data))
          .catch(console.error)
          .finally(() => setLoadingCities(false));
      }

      // Load barangays
      if (editingAddress.city_code) {
        setLoadingBarangays(true);
        getBarangays(editingAddress.city_code)
          .then((data) => setBarangays(data))
          .catch(console.error)
          .finally(() => setLoadingBarangays(false));
      }
    } else if (isOpen && !editingAddress) {
      setSubmitAttempted(false);
      // Reset for new address
      setFormData({
        label: "home",
        recipient_name: "",
        phone: "",
        street_address: "",
        barangay: "",
        city: "",
        province: "",
        region: "",
        postal_code: "",
        country: "Philippines",
        region_code: "",
        province_code: "",
        city_code: "",
        barangay_code: "",
        is_default: false,
        notes: "",
      });
      setProvinces([]);
      setCities([]);
      setBarangays([]);
      setPinConfirmed(false);
      setPinLocation({ lat: 14.5995, lng: 120.9842 });
      setIsPinEditable(true);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- toE164Phone is a stable pure function with no external deps
  }, [isOpen, editingAddress]);

  const handlePinLocationChange = useCallback((pos: LatLng) => {
    setPinLocation((prev) => {
      // If position actually changed by user interaction, uncheck confirmation
      if (prev.lat !== pos.lat || prev.lng !== pos.lng) {
        setPinConfirmed(false);
      }
      return pos;
    });
  }, []);

  // Auto-geocode: fly map whenever region/province/city/barangay/street change
  useEffect(() => {
    const { city, barangay, street_address, province, region } = formData;
    if (!region) return;

    let cancelled = false;

    const timer = setTimeout(async () => {
      const parts = [street_address, barangay, city, province, region, "Philippines"]
        .map((s) => s?.trim())
        .filter(Boolean);

      if (parts.length < 1) return;

      // Use zoom proportional to how specific the address is
      const zoom = street_address?.trim()
        ? 17
        : barangay?.trim()
        ? 16
        : city?.trim()
        ? 14
        : province?.trim()
        ? 11
        : 10;

      try {
        const query = encodeURIComponent(parts.join(", "));
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?q=${query}&format=json&limit=1&countrycodes=ph`,
          { headers: { "Accept-Language": "en" } },
        );
        const data = (await res.json()) as Array<{ lat: string; lon: string }>;
        if (!cancelled && data.length > 0) {
          const loc = { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon), zoom };
          setPinLocation({ lat: loc.lat, lng: loc.lng });
          setFlyTo(loc);
        }
      } catch {
        // silently ignore geocoding failures
      }
    }, 800);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.region, formData.province, formData.city, formData.barangay, formData.street_address]);

  // Handle region change
  const handleRegionChange = (regionCode: string) => {
    const selectedRegion = regions.find((r) => r.code === regionCode);
    if (!selectedRegion) return;

    setFormData((prev) => ({
      ...prev,
      region: selectedRegion.name,
      region_code: regionCode,
      province: "",
      province_code: "",
      city: "",
      city_code: "",
      barangay: "",
      barangay_code: "",
    }));

    setProvinces([]);
    setCities([]);
    setBarangays([]);

    if (isNCR(regionCode)) {
      setLoadingCities(true);
      getCitiesByRegion(regionCode)
        .then((data) => setCities(data))
        .catch(console.error)
        .finally(() => setLoadingCities(false));
    } else {
      setLoadingProvinces(true);
      getProvinces(regionCode)
        .then((data) => setProvinces(data))
        .catch(console.error)
        .finally(() => setLoadingProvinces(false));
    }
  };

  // Handle province change
  const handleProvinceChange = (provinceCode: string) => {
    const selectedProvince = provinces.find((p) => p.code === provinceCode);
    if (!selectedProvince) return;

    setFormData((prev) => ({
      ...prev,
      province: selectedProvince.name,
      province_code: provinceCode,
      city: "",
      city_code: "",
      barangay: "",
      barangay_code: "",
    }));

    setCities([]);
    setBarangays([]);

    setLoadingCities(true);
    getCitiesMunicipalities(provinceCode)
      .then((data) => setCities(data))
      .catch(console.error)
      .finally(() => setLoadingCities(false));
  };

  // Handle city change
  const handleCityChange = (cityCode: string) => {
    const selectedCity = cities.find((c) => c.code === cityCode);
    if (!selectedCity) return;

    setFormData((prev) => ({
      ...prev,
      city: selectedCity.name,
      city_code: cityCode,
      barangay: "",
      barangay_code: "",
    }));

    setBarangays([]);

    setLoadingBarangays(true);
    getBarangays(cityCode)
      .then((data) => setBarangays(data))
      .catch(console.error)
      .finally(() => setLoadingBarangays(false));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    setSubmitAttempted(true);

    const localPhoneDigits = extractLocalPhoneDigits(formData.phone);
    const phoneValue = isValidPhoneInput(formData.phone) ? `+63${localPhoneDigits}` : "";

    if (phoneInputRef.current) {
      phoneInputRef.current.setCustomValidity(
        phoneValue ? "" : "Please enter a valid phone number (e.g. +63 933 3288 897).",
      );
    }

    const provinceRequired = !!formData.region_code && !isNCR(formData.region_code);
    const hasValidationError =
      !formData.recipient_name.trim() ||
      !phoneValue ||
      !pinConfirmed ||
      !formData.region_code ||
      (provinceRequired && !formData.province_code) ||
      !formData.city_code ||
      !formData.barangay.trim() ||
      !formData.street_address.trim() ||
      !formData.postal_code.trim();

    if (hasValidationError) {
      if (formRef.current) {
        formRef.current.reportValidity();

        const firstInvalidField = formRef.current.querySelector<HTMLElement>(
          "input:invalid, select:invalid, textarea:invalid",
        );

        if (firstInvalidField) {
          firstInvalidField.scrollIntoView({ behavior: "smooth", block: "center" });
          window.setTimeout(() => {
            if (firstInvalidField instanceof HTMLElement) {
              firstInvalidField.focus({ preventScroll: true });
            }
          }, 120);
        }
      }
      return;
    }

    setSaving(true);
    try {
      await onSave({
        ...formData,
        phone: phoneValue,
        latitude: parseFloat(pinLocation.lat.toFixed(6)),
        longitude: parseFloat(pinLocation.lng.toFixed(6)),
      });
      setSubmitAttempted(false);
      onClose();
    } catch (error) {
      console.error("Error saving address:", error);
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  const selectClasses =
    "w-full h-11 px-4 pr-10 rounded-xl border border-gray-200 dark:border-gray-700 bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary appearance-none disabled:opacity-50 disabled:cursor-not-allowed";

  const inputClasses =
    "w-full h-11 px-4 rounded-xl border border-gray-200 dark:border-gray-700 bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary placeholder:text-muted-foreground";

  const invalidFieldClasses =
    "border-red-500 dark:border-red-500 focus:border-red-500 focus:ring-red-500/30";

  const handlePhoneChange = (value: string) => {
    if (phoneInputRef.current) {
      phoneInputRef.current.setCustomValidity("");
    }

    setFormData((prev) => ({
      ...prev,
      phone: toE164Phone(value),
    }));
  };

  const handleInvalidCapture = (e: React.FormEvent<HTMLFormElement>) => {
    setSubmitAttempted(true);

    const invalidField = e.target as HTMLElement;
    if (invalidField && invalidField.scrollIntoView) {
      invalidField.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  return (
    <div className="fixed inset-0 !m-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-card border border-border rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-hidden flex flex-col animate-scaleIn">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-full bg-primary/10 flex items-center justify-center">
              <MapPin className="w-5 h-5 text-primary" />
            </div>
            <h2 className="text-xl font-bold text-foreground">
              {editingAddress ? "Edit Address" : "Add New Address"}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="size-8 rounded-full hover:bg-muted flex items-center justify-center transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <form
          id="address-form"
          ref={formRef}
          onSubmit={handleSubmit}
          onInvalidCapture={handleInvalidCapture}
          className="flex-1 overflow-y-auto p-4 md:p-6"
        >
          <div className="grid grid-cols-2 gap-3 md:gap-5">
            {/* Label */}
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground">
                Address Label <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <select
                  value={formData.label}
                  onChange={(e) =>
                    setFormData({ ...formData, label: e.target.value })
                  }
                  className={selectClasses}
                  required
                >
                  <option value="home">Home</option>
                  <option value="work">Work</option>
                  <option value="office">Office</option>
                  <option value="other">Other</option>
                </select>
                <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
              </div>
            </div>

            {/* Recipient Name */}
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground">
                Recipient Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={formData.recipient_name}
                onChange={(e) =>
                  setFormData({ ...formData, recipient_name: e.target.value })
                }
                placeholder="Full name"
                className={`${inputClasses} ${
                  submitAttempted && !formData.recipient_name.trim()
                    ? invalidFieldClasses
                    : ""
                }`}
                required
              />
            </div>

            {/* Phone */}
            <div className="space-y-1.5 col-span-2">
              <label className="text-sm font-medium text-foreground">
                Phone Number <span className="text-red-500">*</span>
              </label>
              <input
                ref={phoneInputRef}
                type="text"
                value={formatPhoneDisplay(formData.phone)}
                onChange={(e) => handlePhoneChange(e.target.value)}
                onPaste={(e) => {
                  e.preventDefault();
                  const pasted = e.clipboardData.getData("text");
                  handlePhoneChange(pasted);
                }}
                inputMode="numeric"
                maxLength={16}
                placeholder="+63 933 3288 897"
                className={`${inputClasses} ${
                  submitAttempted && !isValidPhoneInput(formData.phone)
                    ? invalidFieldClasses
                    : ""
                }`}
                required
              />
            </div>

            {/* Region */}
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground">
                Region <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <select
                  value={formData.region_code}
                  onChange={(e) => handleRegionChange(e.target.value)}
                  disabled={loadingRegions}
                  className={`${selectClasses} ${
                    submitAttempted && !formData.region_code
                      ? invalidFieldClasses
                      : ""
                  }`}
                  required
                >
                  <option value="">Select Region</option>
                  {regions.map((r) => (
                    <option key={r.code} value={r.code}>
                      {r.name} ({r.regionName})
                    </option>
                  ))}
                </select>
                <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
                  {loadingRegions ? (
                    <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-muted-foreground" />
                  )}
                </div>
              </div>
            </div>

            {/* Province */}
            {formData.region_code && !isNCR(formData.region_code) && (
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-foreground">
                  Province <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <select
                    value={formData.province_code}
                    onChange={(e) => handleProvinceChange(e.target.value)}
                    disabled={loadingProvinces || provinces.length === 0}
                    className={`${selectClasses} ${
                      submitAttempted && !formData.province_code
                        ? invalidFieldClasses
                        : ""
                    }`}
                    required
                  >
                    <option value="">Select Province</option>
                    {provinces.map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
                    {loadingProvinces ? (
                      <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-muted-foreground" />
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* City/Municipality */}
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground">
                City / Municipality <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <select
                  value={formData.city_code}
                  onChange={(e) => handleCityChange(e.target.value)}
                  disabled={loadingCities || cities.length === 0}
                  className={`${selectClasses} ${
                    submitAttempted && !formData.city_code
                      ? invalidFieldClasses
                      : ""
                  }`}
                  required
                >
                  <option value="">Select City / Municipality</option>
                  {cities.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
                  {loadingCities ? (
                    <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-muted-foreground" />
                  )}
                </div>
              </div>
            </div>

            {/* Barangay */}
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground">
                Barangay <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={formData.barangay}
                onChange={(e) =>
                  setFormData({ ...formData, barangay: e.target.value })
                }
                placeholder="Enter barangay"
                className={`${inputClasses} ${
                  submitAttempted && !formData.barangay.trim()
                    ? invalidFieldClasses
                    : ""
                }`}
                required
                list="barangay-suggestions"
              />
              {barangays.length > 0 && (
                <datalist id="barangay-suggestions">
                  {barangays.map((b) => (
                    <option key={b.code} value={b.name} />
                  ))}
                </datalist>
              )}
            </div>

            {/* Street Address */}
            <div className="space-y-1.5 col-span-2">
              <label className="text-sm font-medium text-foreground">
                Street Address <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={formData.street_address}
                onChange={(e) =>
                  setFormData({ ...formData, street_address: e.target.value })
                }
                placeholder="House/Unit No., Street, Building"
                className={`${inputClasses} ${
                  submitAttempted && !formData.street_address.trim()
                    ? invalidFieldClasses
                    : ""
                }`}
                required
              />
            </div>

            {/* Map Pin Picker */}
            <div className="space-y-2 col-span-2">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium text-foreground flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-red-500" />
                  Pin Your Location <span className="text-red-500">*</span>
                </label>
                {!isPinEditable && (
                  <button
                    type="button"
                    onClick={() => setIsPinEditable(true)}
                    className="text-sm font-medium text-primary hover:underline flex items-center gap-1"
                  >
                    Edit Pin
                  </button>
                )}
              </div>
              {isPinEditable && (
                <p className="text-xs text-muted-foreground">Move the map so the pin points to your exact address, then confirm below.</p>
              )}
              <div className="relative rounded-xl overflow-hidden border border-border" style={{ height: 240 }}>
                {!isPinEditable && (
                  <div className="absolute inset-0 z-[2000] bg-white/10 cursor-not-allowed" title="Click Edit Pin to change location" />
                )}
                <MapContainer
                  center={[pinLocation.lat, pinLocation.lng]}
                  zoom={15}
                  style={{ height: "100%", width: "100%" }}
                  scrollWheelZoom
                >
                  <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  />
                  <FlyToLocation flyTo={flyTo} />
                  <MapMoveHandler onChange={handlePinLocationChange} />
                </MapContainer>
                {/* Use my location button — inside map, bottom right */}
                <button
                  type="button"
                  onClick={() => {
                    setGettingLocation(true);
                    navigator.geolocation.getCurrentPosition(
                      async (pos) => {
                        const loc = { lat: pos.coords.latitude, lng: pos.coords.longitude };
                        setPinLocation(loc);
                        setFlyTo(loc);
                        try {
                          const res = await fetch(
                            `https://nominatim.openstreetmap.org/reverse?lat=${loc.lat}&lon=${loc.lng}&format=json&addressdetails=1`,
                            { headers: { "Accept-Language": "en" } },
                          );
                          const data = (await res.json()) as {
                            address?: Record<string, string>;
                          };
                          const addr = data.address ?? {};
                          const norm = (s: string) =>
                            s.toLowerCase().replace(/[^a-z0-9]/g, "");
                          // Only match when BOTH sides are non-empty
                          const fuzzy = (a: string, b: string) => {
                            if (!a || !b) return false;
                            const na = norm(a), nb = norm(b);
                            return na.includes(nb) || nb.includes(na);
                          };
                          // Scan all Nominatim fields for a match against an item name
                          const anyFieldMatch = <T extends { name: string }>(
                            items: T[],
                          ): T | undefined =>
                            items.find((item) =>
                              Object.values(addr).some(
                                (v) => typeof v === "string" && fuzzy(item.name, v),
                              ),
                            );

                          const streetNum = addr.house_number ?? "";
                          const streetName = addr.road ?? addr.street ?? "";
                          const street = [streetNum, streetName]
                            .filter(Boolean)
                            .join(" ");
                          const postal = addr.postcode ?? "";

                          // Priority-ordered hints (PH-specific Nominatim fields)
                          const regionHint = addr.state ?? addr.region ?? "";
                          const provinceHint =
                            addr.province ?? addr.county ?? addr.state_district ?? "";
                          const cityHint =
                            addr.city ??
                            addr.city_district ??
                            addr.municipality ??
                            addr.town ??
                            "";
                          const barangayHint =
                            addr.village ??
                            addr.suburb ??
                            addr.neighbourhood ??
                            addr.quarter ??
                            "";

                          // --- Region ---
                          const allRegions = await getRegions();
                          const matchedRegion =
                            allRegions.find((r) => fuzzy(r.name, regionHint)) ??
                            (regionHint.toLowerCase().includes("metro manila") ||
                            regionHint.toLowerCase().includes("national capital")
                              ? allRegions.find((r) =>
                                  r.name.toLowerCase().includes("capital"),
                                )
                              : undefined) ??
                            anyFieldMatch(allRegions);

                          const updatedData: UserAddressInput = {
                            ...formData,
                            street_address: street || formData.street_address,
                            postal_code: postal || formData.postal_code,
                            country: "Philippines",
                          };

                          if (matchedRegion) {
                            updatedData.region = matchedRegion.name;
                            updatedData.region_code = matchedRegion.code;

                            // --- Province ---
                            let allProvinces: import("../services/psgc").PsgcProvince[] = [];
                            if (!isNCR(matchedRegion.code)) {
                              setLoadingProvinces(true);
                              allProvinces = await getProvinces(matchedRegion.code);
                              setProvinces(allProvinces);
                              setLoadingProvinces(false);
                            }
                            const matchedProvince =
                              allProvinces.find((p) => fuzzy(p.name, provinceHint)) ??
                              anyFieldMatch(allProvinces);
                            updatedData.province = matchedProvince?.name ?? "";
                            updatedData.province_code = matchedProvince?.code ?? "";

                            // --- City / Municipality ---
                            let allCities: import("../services/psgc").PsgcCityMunicipality[] = [];
                            setLoadingCities(true);
                            if (matchedProvince?.code) {
                              allCities = await getCitiesMunicipalities(matchedProvince.code);
                            } else if (isNCR(matchedRegion.code)) {
                              allCities = await getCitiesByRegion(matchedRegion.code);
                            }
                            setCities(allCities);
                            setLoadingCities(false);

                            const matchedCity =
                              allCities.find((c) => fuzzy(c.name, cityHint)) ??
                              anyFieldMatch(allCities);
                            updatedData.city = matchedCity?.name ?? cityHint;
                            updatedData.city_code = matchedCity?.code ?? "";

                            // --- Barangay ---
                            if (matchedCity?.code) {
                              const allBarangays = await getBarangays(matchedCity.code);
                              setBarangays(allBarangays);
                              const matchedBarangay =
                                allBarangays.find((b) => fuzzy(b.name, barangayHint)) ??
                                anyFieldMatch(allBarangays);
                              updatedData.barangay = matchedBarangay?.name ?? barangayHint;
                              updatedData.barangay_code = matchedBarangay?.code ?? "";
                            } else {
                              updatedData.barangay = barangayHint;
                              updatedData.barangay_code = "";
                            }
                          }

                          setFormData(updatedData);
                          setPinConfirmed(false);
                        } catch {
                          // reverse geocoding failed — pin is still moved
                        }
                        setGettingLocation(false);
                      },
                      () => setGettingLocation(false),
                    );
                  }}
                  disabled={gettingLocation}
                  className="absolute bottom-3 right-3 z-[1001] w-10 h-10 rounded-xl bg-white shadow-md flex items-center justify-center hover:bg-gray-50 active:scale-95 transition-all disabled:opacity-50"
                  title="Use my location"
                >
                  {gettingLocation
                    ? <Loader2 className="w-5 h-5 animate-spin text-blue-500" />
                    : <Navigation className="w-5 h-5 text-blue-500" />}
                </button>
                {/* Fixed center pin — always at the map center */}
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none" style={{ zIndex: 1000 }}>
                  <div className="flex flex-col items-center -translate-y-1/2">
                    {/* Pulse ring */}
                    <span className="absolute w-10 h-10 rounded-full bg-red-500/30 animate-ping" />
                    {/* Pin head */}
                    <div className="w-8 h-8 rounded-full bg-red-500 border-[3px] border-white shadow-lg flex items-center justify-center relative z-10">
                      <div className="w-2.5 h-2.5 rounded-full bg-white" />
                    </div>
                    {/* Thin stem */}
                    <div className="w-[2px] h-4 bg-red-500" />
                    {/* Sharp tip */}
                    <div
                      className="w-0 h-0"
                      style={{
                        borderLeft: "3px solid transparent",
                        borderRight: "3px solid transparent",
                        borderTop: "6px solid rgb(239 68 68)",
                        marginTop: "-1px",
                      }}
                    />
                    {/* Ground shadow */}
                    <div className="w-3 h-1 bg-black/20 rounded-full blur-[2px] mt-0.5" />
                  </div>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                📍 {pinLocation.lat.toFixed(6)}, {pinLocation.lng.toFixed(6)}
              </p>
              {/* Pin confirmation checkbox */}
              {isPinEditable && (
                <label className={`flex items-start gap-2.5 cursor-pointer p-3 rounded-xl border transition-colors ${
                  submitAttempted && !pinConfirmed
                    ? "border-red-500 bg-red-500/5"
                    : pinConfirmed
                    ? "border-green-500 bg-green-500/5"
                    : "border-border bg-muted/40"
                }`}>
                  <input
                    type="checkbox"
                    checked={pinConfirmed}
                    onChange={(e) => setPinConfirmed(e.target.checked)}
                    className="mt-0.5 size-4 rounded border-gray-300 text-primary focus:ring-primary"
                  />
                  <span className="text-sm text-foreground leading-snug">
                    I confirm the pin is placed at my correct address location.
                    {submitAttempted && !pinConfirmed && (
                      <span className="block text-xs text-red-500 mt-0.5">Please confirm your pin location to continue.</span>
                    )}
                  </span>
                </label>
              )}
            </div>

            {/* ZIP Code */}
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground">
                ZIP Code <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={formData.postal_code}
                onChange={(e) =>
                  setFormData({ ...formData, postal_code: e.target.value })
                }
                placeholder="e.g. 1000"
                maxLength={4}
                className={`${inputClasses} ${
                  submitAttempted && !formData.postal_code.trim()
                    ? invalidFieldClasses
                    : ""
                }`}
                required
              />
            </div>

            {/* Notes */}
            <div className="space-y-1.5 col-span-2">
              <label className="text-sm font-medium text-foreground">
                Delivery Notes (Optional)
              </label>
              <textarea
                value={formData.notes}
                onChange={(e) =>
                  setFormData({ ...formData, notes: e.target.value })
                }
                placeholder="e.g. Ring doorbell, leave at gate, etc."
                rows={3}
                className={inputClasses}
              />
            </div>

            {/* Default checkbox */}
            <div className="space-y-1.5 col-span-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.is_default}
                  onChange={(e) =>
                    setFormData({ ...formData, is_default: e.target.checked })
                  }
                  className="size-4 rounded border-gray-300 text-primary focus:ring-primary"
                />
                <span className="text-sm text-foreground">
                  Set as default address
                </span>
              </label>
            </div>
          </div>
        </form>

        {/* Footer */}
        <div className="flex gap-3 p-6 border-t border-border">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="flex-1 h-11 rounded-full border border-border font-semibold text-foreground hover:bg-muted transition-all disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="address-form"
            disabled={saving}
            className="flex-1 h-11 rounded-full bg-primary text-primary-foreground font-semibold hover:brightness-95 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Saving...
              </>
            ) : (
              "Save Address"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
