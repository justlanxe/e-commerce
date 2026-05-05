import { useState, useEffect, useRef } from "react";
import { X, MapPin, Loader2, ChevronDown } from "lucide-react";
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
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- toE164Phone is a stable pure function with no external deps
  }, [isOpen, editingAddress]);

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
          className="flex-1 overflow-y-auto p-6"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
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
            <div className="space-y-1.5 md:col-span-2">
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
            <div className="space-y-1.5 md:col-span-2">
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
            <div className="space-y-1.5 md:col-span-2">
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
            <div className="space-y-1.5 md:col-span-2">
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
