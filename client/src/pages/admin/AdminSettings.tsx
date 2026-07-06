import { useEffect, useState } from "react";
import {
  Settings,
  Store,
  Mail,
  CreditCard,
  Shield,
  Bell,
  Save,
  X,
  Edit,
  Check,
  Globe,
  Eye,
  EyeOff,
  Ticket,
  Plus,
  Trash2,
  BarChart2,
  Home,
  Sparkles,
  Calendar,
  Upload,
  Layout,
} from "lucide-react";
import { Button } from "../../components/ui/button";
import { apiService, api } from "../../services/api";
import type { Category as ApiCategory, TrustStatsOverrides } from "../../services/api";
import { useToast } from "../../context/ToastContext";

type ModalType =
  | "store"
  | "email"
  | "payment"
  | "security"
  | "notifications"
  | "appearance"
  | "hero"
  | "coupons"
  | "landing-stats"
  | "landing-theme"
  | "banner-images"
  | null;

interface Coupon {
  code: string;
  type: "percentage" | "fixed";
  value: number;
  minOrder: number;
  maxUses: number;
  usedCount: number;
  isActive: boolean;
  expiresAt: string;
}

interface SettingsData {
  store: {
    name: string;
    description: string;
    email: string;
    phone: string;
    address: string;
    currency: string;
    timezone: string;
  };
  email: {
    smtpHost: string;
    smtpPort: string;
    smtpUsername: string;
    smtpPassword: string;
    fromEmail: string;
    fromName: string;
  };
  payment: {
    stripeEnabled: boolean;
    stripePublicKey: string;
    stripeSecretKey: string;
    paypalEnabled: boolean;
    paypalClientId: string;
    paypalSecret: string;
  };
  security: {
    twoFactorEnabled: boolean;
    sessionTimeout: number;
    passwordMinLength: number;
    requireSpecialChar: boolean;
    maxLoginAttempts: number;
  };
  notifications: {
    orderConfirmation: boolean;
    orderShipped: boolean;
    lowStock: boolean;
    newUser: boolean;
    productReviews: boolean;
  };
  appearance: {
    theme: "light" | "dark" | "auto";
    primaryColor: string;
    sidebarCollapsed: boolean;
  };
  coupons: {
    coupons: Coupon[];
  };
}

export default function AdminSettings() {
  const HERO_CATEGORY_LIMIT = 4;
  const { addToast } = useToast();

  const [activeModal, setActiveModal] = useState<ModalType>(null);
  const [settings, setSettings] = useState<SettingsData>({
    store: {
      name: "KST Merchandising",
      description: "Custom merchandise and promotional products",
      email: "support@kst-merch.com",
      phone: "+63 (2) 8123-4567",
      address: "123 Business St, Makati City, Metro Manila 1200",
      currency: "PHP",
      timezone: "Asia/Manila",
    },
    email: {
      smtpHost: "smtp.gmail.com",
      smtpPort: "587",
      smtpUsername: "noreply@kst-merch.com",
      smtpPassword: "********",
      fromEmail: "noreply@kst-merch.com",
      fromName: "KST Merchandising",
    },
    payment: {
      stripeEnabled: true,
      stripePublicKey: "pk_test_xxxxxxxxxxxxx",
      stripeSecretKey: "sk_test_xxxxxxxxxxxxx",
      paypalEnabled: false,
      paypalClientId: "",
      paypalSecret: "",
    },
    security: {
      twoFactorEnabled: false,
      sessionTimeout: 30,
      passwordMinLength: 8,
      requireSpecialChar: true,
      maxLoginAttempts: 5,
    },
    notifications: {
      orderConfirmation: true,
      orderShipped: true,
      lowStock: true,
      newUser: false,
      productReviews: true,
    },
    appearance: {
      theme: "auto",
      primaryColor: "#3b82f6",
      sidebarCollapsed: false,
    },
    coupons: {
      coupons: [
        {
          code: "WELCOME10",
          type: "percentage",
          value: 10,
          minOrder: 500,
          maxUses: 100,
          usedCount: 34,
          isActive: true,
          expiresAt: "2026-12-31",
        },
        {
          code: "FLAT50",
          type: "fixed",
          value: 50,
          minOrder: 1000,
          maxUses: 50,
          usedCount: 12,
          isActive: true,
          expiresAt: "2026-06-30",
        },
      ],
    },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [formData, setFormData] = useState<Record<string, any>>({});
  const [showPassword, setShowPassword] = useState(false);
  const [saved, setSaved] = useState(false);
  const [heroCategories, setHeroCategories] = useState<ApiCategory[]>([]);
  const [heroCategorySlugs, setHeroCategorySlugs] = useState<string[]>([]);
  const [heroSettingsLoading, setHeroSettingsLoading] = useState(true);
  const [heroSettingsSaving, setHeroSettingsSaving] = useState(false);
  const [heroSettingsSaved, setHeroSettingsSaved] = useState(false);
  const [heroSettingsError, setHeroSettingsError] = useState<string | null>(null);

  const [trustStatsLoading, setTrustStatsLoading] = useState(true);
  const [trustStatsSaving, setTrustStatsSaving] = useState(false);
  const [trustStatsSaved, setTrustStatsSaved] = useState(false);
  const [trustStatsError, setTrustStatsError] = useState<string | null>(null);
  const [totalCustomers, setTotalCustomers] = useState<number>(0);
  const [trustStatsForm, setTrustStatsForm] = useState<{
    show_happy_customers: boolean;
    show_average_rating: boolean;
    show_products_created: boolean;
    happy_customers: string;
  }>({
    show_happy_customers: true,
    show_average_rating: true,
    show_products_created: true,
    happy_customers: "",
  });

  const [bannerImages, setBannerImages] = useState<string[]>([]);
  const [bannerUploading, setBannerUploading] = useState(false);
  const [showCropModal, setShowCropModal] = useState(false);
  const [cropImageIndex, setCropImageIndex] = useState(0);
  const [cropArea, setCropArea] = useState({ x: 0, y: 0, width: 100, height: 100 });
  const [showThemeDates, setShowThemeDates] = useState(false);

  useEffect(() => {
    let isActive = true;

    const loadHeroSettings = async () => {
      try {
        setHeroSettingsLoading(true);
        setHeroSettingsError(null);

        const [categoriesData, storefrontSettings] = await Promise.all([
          apiService.getCategories(),
          apiService.admin.storefrontSettings.get().catch(() => null),
        ]);

        if (!isActive) {
          return;
        }

        const activeCategories = categoriesData.filter(
          (category) => category.is_active !== false,
        );

        setHeroCategories(activeCategories);
        setHeroCategorySlugs(storefrontSettings?.hero_category_slugs || []);
      } catch (error) {
        if (!isActive) {
          return;
        }

        console.error("Failed to load hero settings", error);
        setHeroSettingsError("Unable to load hero panel category settings.");
      } finally {
        if (isActive) {
          setHeroSettingsLoading(false);
        }
      }
    };

    void loadHeroSettings();

    return () => {
      isActive = false;
    };
  }, []);

  useEffect(() => {
    let isActive = true;

    const loadTrustStats = async () => {
      try {
        setTrustStatsLoading(true);
        setTrustStatsError(null);
        const data = await apiService.admin.storefrontSettings.get();
        if (!isActive) return;
        setTotalCustomers(data.total_customers);
        const ov = data.trust_stats_overrides;
        setTrustStatsForm({
          show_happy_customers: ov.show_happy_customers,
          show_average_rating: ov.show_average_rating,
          show_products_created: ov.show_products_created,
          happy_customers: ov.happy_customers != null ? String(ov.happy_customers) : "",
        });
      } catch {
        if (!isActive) return;
        setTrustStatsError("Unable to load landing page stats settings.");
      } finally {
        if (isActive) setTrustStatsLoading(false);
      }
    };

    void loadTrustStats();
    return () => { isActive = false; };
  }, []);

  const handleToggleHeroCategory = (slug: string) => {
    setHeroSettingsSaved(false);
    setHeroSettingsError(null);

    setHeroCategorySlugs((prev) => {
      if (prev.includes(slug)) {
        return prev.filter((item) => item !== slug);
      }

      if (prev.length >= HERO_CATEGORY_LIMIT) {
        return prev;
      }

      return [...prev, slug];
    });
  };

  const handleSaveHeroCategories = async (closeOnSuccess: boolean = false) => {
    try {
      setHeroSettingsSaving(true);
      setHeroSettingsError(null);

      const payload = await apiService.admin.storefrontSettings.updateHeroCategories(
        heroCategorySlugs,
      );

      setHeroCategorySlugs(payload.hero_category_slugs);
      setHeroSettingsSaved(true);
      setSaved(true);
      if (closeOnSuccess) {
        setActiveModal(null);
      }
      setTimeout(() => setHeroSettingsSaved(false), 3000);
      setTimeout(() => setSaved(false), 3000);
    } catch (error: unknown) {
      console.error("Failed to save hero settings", error);

      const responseData =
        error && typeof error === "object" && "response" in error
          ? (error as { response?: { data?: Record<string, unknown> } }).response?.data
          : undefined;

      const apiMessage =
        typeof responseData?.hero_category_slugs === "string"
          ? responseData.hero_category_slugs
          : null;

      setHeroSettingsError(apiMessage || "Failed to save hero panel categories.");
    } finally {
      setHeroSettingsSaving(false);
    }
  };

  const handleSaveTrustStats = async (closeOnSuccess = false) => {
    try {
      setTrustStatsSaving(true);
      setTrustStatsError(null);
      const overrides: Partial<TrustStatsOverrides> = {
        show_happy_customers: trustStatsForm.show_happy_customers,
        show_average_rating: trustStatsForm.show_average_rating,
        show_products_created: trustStatsForm.show_products_created,
        happy_customers:
          trustStatsForm.happy_customers.trim() !== ""
            ? parseInt(trustStatsForm.happy_customers, 10)
            : null,
      };
      const data = await apiService.admin.storefrontSettings.updateTrustStats(overrides);
      setTotalCustomers(data.total_customers);
      const ov = data.trust_stats_overrides;
      setTrustStatsForm({
        show_happy_customers: ov.show_happy_customers,
        show_average_rating: ov.show_average_rating,
        show_products_created: ov.show_products_created,
        happy_customers: ov.happy_customers != null ? String(ov.happy_customers) : "",
      });
      setTrustStatsSaved(true);
      setSaved(true);
      if (closeOnSuccess) setActiveModal(null);
      setTimeout(() => setTrustStatsSaved(false), 3000);
      setTimeout(() => setSaved(false), 3000);
    } catch {
      setTrustStatsError("Failed to save landing page stats settings.");
    } finally {
      setTrustStatsSaving(false);
    }
  };

  const handleSaveLandingTheme = async (closeOnSuccess = false) => {
    try {
      await apiService.admin.storefrontSettings.updateLandingTheme(
        formData.selectedTheme || null,
        formData.customBackgroundImage || null,
      );

      // Save theme dates if any are set
      const themeDates = {
        christmas_theme_date: formData.christmasThemeDate || null,
        new_year_theme_date: formData.newYearThemeDate || null,
        anniversary_theme_date: formData.anniversaryThemeDate || null,
        custom_theme_date: formData.customThemeDate || null,
      };

      const hasThemeDate = Object.values(themeDates).some((v) => v !== null);
      if (hasThemeDate) {
        await api.patch("/storefront-settings/", themeDates);
      }

      setSaved(true);
      addToast("Theme saved successfully", "success", 3000, "Your landing page theme has been updated.");
      if (closeOnSuccess) {
        setActiveModal(null);
      }
      setTimeout(() => setSaved(false), 3000);
    } catch (error) {
      console.error("Failed to save landing theme", error);
      addToast("Failed to save theme", "error", 3000, "There was an error saving your theme. Please try again.");
    }
  };

  const settingsGroups = [
    {
      group: "Storefront",
      items: [
        {
          id: "store",
          title: "Store Profile",
          description: "Your store name, contact info, currency, and timezone",
          icon: Store,
          color: "text-blue-600",
          bgColor: "bg-blue-100 dark:bg-blue-900/20",
        },
        {
          id: "hero",
          title: "Hero Categories",
          description: "Choose up to 4 categories to feature in the homepage hero panel",
          icon: Globe,
          color: "text-indigo-600",
          bgColor: "bg-indigo-100 dark:bg-indigo-900/20",
        },
        {
          id: "landing-stats",
          title: "Homepage Stats",
          description: "Control the trust stats shown on the homepage (customers, rating, products)",
          icon: BarChart2,
          color: "text-rose-600",
          bgColor: "bg-rose-100 dark:bg-rose-900/20",
        },
        {
          id: "landing-theme",
          title: "Background Theme",
          description: "Customize the landing page background and theme settings",
          icon: Settings,
          color: "text-violet-600",
          bgColor: "bg-violet-100 dark:bg-violet-900/20",
        },
        {
          id: "banner-images",
          title: "Banner Images",
          description: "Manage announcement banner images for product pages",
          icon: Layout,
          color: "text-indigo-600",
          bgColor: "bg-indigo-100 dark:bg-indigo-900/20",
        },
      ],
    },
    {
      group: "Commerce",
      items: [
        {
          id: "payment",
          title: "Payment Methods",
          description: "Set up and manage payment gateways for your store",
          icon: CreditCard,
          color: "text-purple-600",
          bgColor: "bg-purple-100 dark:bg-purple-900/20",
        },
        {
          id: "coupons",
          title: "Coupons & Discounts",
          description: "Create and manage discount codes for your customers",
          icon: Ticket,
          color: "text-teal-600",
          bgColor: "bg-teal-100 dark:bg-teal-900/20",
        },
      ],
    },
    {
      group: "Communication",
      items: [
        {
          id: "email",
          title: "Email Setup",
          description: "Configure SMTP credentials for outgoing emails",
          icon: Mail,
          color: "text-green-600",
          bgColor: "bg-green-100 dark:bg-green-900/20",
        },
        {
          id: "notifications",
          title: "Notifications",
          description: "Choose which events trigger automated email alerts",
          icon: Bell,
          color: "text-amber-600",
          bgColor: "bg-amber-100 dark:bg-amber-900/20",
        },
      ],
    },
    {
      group: "Security",
      items: [
        {
          id: "security",
          title: "Security",
          description: "Manage authentication rules, session timeouts, and access policies",
          icon: Shield,
          color: "text-red-600",
          bgColor: "bg-red-100 dark:bg-red-900/20",
        },
      ],
    },
  ];

  const handleOpenModal = async (type: ModalType) => {
    if (type === "landing-theme") {
      try {
        const storefrontSettings = await apiService.admin.storefrontSettings.get();
        setFormData({
          selectedTheme: storefrontSettings.landing_theme || null,
          customBackgroundImage: storefrontSettings.custom_background_image || null,
          christmasThemeDate: storefrontSettings.christmas_theme_date || null,
          newYearThemeDate: storefrontSettings.new_year_theme_date || null,
          anniversaryThemeDate: storefrontSettings.anniversary_theme_date || null,
          customThemeDate: storefrontSettings.custom_theme_date || null,
        });
      } catch (error) {
        console.error("Failed to fetch storefront settings", error);
        setFormData({
          selectedTheme: null,
          customBackgroundImage: null,
          christmasThemeDate: null,
          newYearThemeDate: null,
          anniversaryThemeDate: null,
          customThemeDate: null,
        });
      }
    } else if (type === "banner-images") {
      try {
        const storefrontSettings = await apiService.admin.storefrontSettings.get();
        setBannerImages(storefrontSettings.banner_images || []);
      } catch (error) {
        console.error("Failed to fetch banner images", error);
        setBannerImages([]);
      }
    } else if (type && Object.prototype.hasOwnProperty.call(settings, type)) {
      const settingsKey = type as keyof SettingsData;
      setFormData({ ...settings[settingsKey] });
    } else {
      setFormData({});
    }

    setActiveModal(type);
  };

  const handleSave = (type: keyof SettingsData) => {
    setSettings({
      ...settings,
      [type]: formData,
    });
    setActiveModal(null);
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  const renderModalContent = () => {
    switch (activeModal) {
      case "store":
        return (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Store Name *
              </label>
              <input
                type="text"
                required
                className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                placeholder="Your Store Name"
                value={formData.name || ""}
                onChange={(e) =>
                  setFormData({ ...formData, name: e.target.value })
                }
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Description
              </label>
              <textarea
                rows={3}
                className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                placeholder="Brief description of your store"
                value={formData.description || ""}
                onChange={(e) =>
                  setFormData({ ...formData, description: e.target.value })
                }
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-foreground mb-2">
                  Email *
                </label>
                <input
                  type="email"
                  required
                  className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                  value={formData.email || ""}
                  onChange={(e) =>
                    setFormData({ ...formData, email: e.target.value })
                  }
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-2">
                  Phone
                </label>
                <input
                  type="tel"
                  className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                  value={formData.phone || ""}
                  onChange={(e) =>
                    setFormData({ ...formData, phone: e.target.value })
                  }
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Address
              </label>
              <input
                type="text"
                className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                value={formData.address || ""}
                onChange={(e) =>
                  setFormData({ ...formData, address: e.target.value })
                }
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-foreground mb-2">
                  Currency
                </label>
                <select
                  className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                  value={formData.currency || "PHP"}
                  onChange={(e) =>
                    setFormData({ ...formData, currency: e.target.value })
                  }
                >
                  <option value="PHP">PHP - Philippine Peso</option>
                  <option value="USD">USD - US Dollar</option>
                  <option value="EUR">EUR - Euro</option>
                  <option value="GBP">GBP - British Pound</option>
                  <option value="JPY">JPY - Japanese Yen</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-2">
                  Timezone
                </label>
                <select
                  className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                  value={formData.timezone || "Asia/Manila"}
                  onChange={(e) =>
                    setFormData({ ...formData, timezone: e.target.value })
                  }
                >
                  <option value="Asia/Manila">Philippine Standard Time (PST)</option>
                  <option value="UTC">UTC</option>
                  <option value="America/New_York">Eastern Time (ET)</option>
                  <option value="America/Los_Angeles">Pacific Time (PT)</option>
                  <option value="Asia/Singapore">Singapore Time (SGT)</option>
                </select>
              </div>
            </div>
          </div>
        );

      case "email":
        return (
          <div className="space-y-4">
            <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
              <p className="text-sm text-blue-900 dark:text-blue-100">
                Configure your SMTP server to enable email notifications and
                transactional emails.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-foreground mb-2">
                  SMTP Host *
                </label>
                <input
                  type="text"
                  required
                  className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                  placeholder="smtp.gmail.com"
                  value={formData.smtpHost || ""}
                  onChange={(e) =>
                    setFormData({ ...formData, smtpHost: e.target.value })
                  }
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-2">
                  SMTP Port *
                </label>
                <input
                  type="text"
                  required
                  className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                  placeholder="587"
                  value={formData.smtpPort || ""}
                  onChange={(e) =>
                    setFormData({ ...formData, smtpPort: e.target.value })
                  }
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Username
              </label>
              <input
                type="text"
                className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                value={formData.smtpUsername || ""}
                onChange={(e) =>
                  setFormData({ ...formData, smtpUsername: e.target.value })
                }
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  className="w-full px-4 py-2 pr-10 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                  value={formData.smtpPassword || ""}
                  onChange={(e) =>
                    setFormData({ ...formData, smtpPassword: e.target.value })
                  }
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-foreground mb-2">
                  From Email *
                </label>
                <input
                  type="email"
                  required
                  className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                  value={formData.fromEmail || ""}
                  onChange={(e) =>
                    setFormData({ ...formData, fromEmail: e.target.value })
                  }
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-2">
                  From Name *
                </label>
                <input
                  type="text"
                  required
                  className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                  value={formData.fromName || ""}
                  onChange={(e) =>
                    setFormData({ ...formData, fromName: e.target.value })
                  }
                />
              </div>
            </div>
          </div>
        );

      case "payment":
        return (
          <div className="space-y-6">
            {/* Stripe */}
            <div className="border border-border rounded-lg p-4">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-blue-100 dark:bg-blue-900/20 rounded-lg flex items-center justify-center">
                    <CreditCard className="w-5 h-5 text-blue-600" />
                  </div>
                  <div>
                    <h4 className="font-semibold text-foreground">Stripe</h4>
                    <p className="text-xs text-muted-foreground">
                      Accept credit card payments
                    </p>
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.stripeEnabled || false}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        stripeEnabled: e.target.checked,
                      })
                    }
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-primary/20 rounded-full dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-primary dark:peer-checked:bg-primary"></div>
                </label>
              </div>

              {formData.stripeEnabled && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-2">
                      Publishable Key
                    </label>
                    <input
                      type="text"
                      className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                      placeholder="pk_test_..."
                      value={formData.stripePublicKey || ""}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          stripePublicKey: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-2">
                      Secret Key
                    </label>
                    <input
                      type="password"
                      className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                      placeholder="sk_test_..."
                      value={formData.stripeSecretKey || ""}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          stripeSecretKey: e.target.value,
                        })
                      }
                    />
                  </div>
                </div>
              )}
            </div>

            {/* PayPal */}
            <div className="border border-border rounded-lg p-4">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-blue-100 dark:bg-blue-900/20 rounded-lg flex items-center justify-center">
                    <Globe className="w-5 h-5 text-blue-600" />
                  </div>
                  <div>
                    <h4 className="font-semibold text-foreground">PayPal</h4>
                    <p className="text-xs text-muted-foreground">
                      Accept PayPal payments
                    </p>
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.paypalEnabled || false}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        paypalEnabled: e.target.checked,
                      })
                    }
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-primary/20 rounded-full dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-primary dark:peer-checked:bg-primary"></div>
                </label>
              </div>

              {formData.paypalEnabled && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-2">
                      Client ID
                    </label>
                    <input
                      type="text"
                      className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                      value={formData.paypalClientId || ""}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          paypalClientId: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-2">
                      Secret
                    </label>
                    <input
                      type="password"
                      className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                      value={formData.paypalSecret || ""}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          paypalSecret: e.target.value,
                        })
                      }
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        );

      case "security":
        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between p-4 border border-border rounded-lg">
              <div>
                <h4 className="font-medium text-foreground">
                  Two-Factor Authentication
                </h4>
                <p className="text-sm text-muted-foreground">
                  Add an extra layer of security to your account
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.twoFactorEnabled || false}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      twoFactorEnabled: e.target.checked,
                    })
                  }
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-primary/20 rounded-full dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-primary dark:peer-checked:bg-primary"></div>
              </label>
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Session Timeout (minutes)
              </label>
              <input
                type="number"
                min="5"
                max="120"
                className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                value={formData.sessionTimeout || 30}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    sessionTimeout: parseInt(e.target.value),
                  })
                }
              />
              <p className="text-xs text-muted-foreground mt-1">
                Users will be logged out after this period of inactivity
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Password Minimum Length
              </label>
              <input
                type="number"
                min="6"
                max="32"
                className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                value={formData.passwordMinLength || 8}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    passwordMinLength: parseInt(e.target.value),
                  })
                }
              />
            </div>

            <div className="flex items-center justify-between p-4 border border-border rounded-lg">
              <div>
                <h4 className="font-medium text-foreground">
                  Require Special Characters
                </h4>
                <p className="text-sm text-muted-foreground">
                  Passwords must include special characters
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.requireSpecialChar || false}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      requireSpecialChar: e.target.checked,
                    })
                  }
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-primary/20 rounded-full dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-primary dark:peer-checked:bg-primary"></div>
              </label>
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Max Login Attempts
              </label>
              <input
                type="number"
                min="3"
                max="10"
                className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                value={formData.maxLoginAttempts || 5}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    maxLoginAttempts: parseInt(e.target.value),
                  })
                }
              />
              <p className="text-xs text-muted-foreground mt-1">
                Account will be temporarily locked after this many failed
                attempts
              </p>
            </div>
          </div>
        );

      case "notifications":
        return (
          <div className="space-y-3">
            <div className="flex items-center justify-between p-4 border border-border rounded-lg">
              <div>
                <h4 className="font-medium text-foreground">
                  Order Confirmation
                </h4>
                <p className="text-sm text-muted-foreground">
                  Send confirmation email when orders are placed
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.orderConfirmation !== false}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      orderConfirmation: e.target.checked,
                    })
                  }
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-primary/20 rounded-full dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-primary dark:peer-checked:bg-primary"></div>
              </label>
            </div>

            <div className="flex items-center justify-between p-4 border border-border rounded-lg">
              <div>
                <h4 className="font-medium text-foreground">Order Shipped</h4>
                <p className="text-sm text-muted-foreground">
                  Notify customers when their order is shipped
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.orderShipped !== false}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      orderShipped: e.target.checked,
                    })
                  }
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-primary/20 rounded-full dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-primary dark:peer-checked:bg-primary"></div>
              </label>
            </div>

            <div className="flex items-center justify-between p-4 border border-border rounded-lg">
              <div>
                <h4 className="font-medium text-foreground">Low Stock Alert</h4>
                <p className="text-sm text-muted-foreground">
                  Get notified when products are running low
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.lowStock !== false}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      lowStock: e.target.checked,
                    })
                  }
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-primary/20 rounded-full dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-primary dark:peer-checked:bg-primary"></div>
              </label>
            </div>

            <div className="flex items-center justify-between p-4 border border-border rounded-lg">
              <div>
                <h4 className="font-medium text-foreground">
                  New User Registration
                </h4>
                <p className="text-sm text-muted-foreground">
                  Get notified when new users sign up
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.newUser === true}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      newUser: e.target.checked,
                    })
                  }
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-primary/20 rounded-full dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-primary dark:peer-checked:bg-primary"></div>
              </label>
            </div>

            <div className="flex items-center justify-between p-4 border border-border rounded-lg">
              <div>
                <h4 className="font-medium text-foreground">Product Reviews</h4>
                <p className="text-sm text-muted-foreground">
                  Get notified about new product reviews
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.productReviews !== false}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      productReviews: e.target.checked,
                    })
                  }
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-primary/20 rounded-full dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-primary dark:peer-checked:bg-primary"></div>
              </label>
            </div>
          </div>
        );

      case "coupons":
        return (
          <div className="space-y-4">
            <div className="bg-teal-50 dark:bg-teal-900/20 border border-teal-200 dark:border-teal-800 rounded-lg p-4">
              <p className="text-sm text-teal-900 dark:text-teal-100">
                Create discount coupons that customers can apply at checkout.
              </p>
            </div>

            {/* Existing Coupons */}
            {(formData.coupons || []).map((coupon: Coupon, index: number) => (
              <div
                key={index}
                className="border border-border rounded-lg p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h4 className="font-semibold text-foreground">
                    Coupon #{index + 1}
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      const updated = [...(formData.coupons || [])];
                      updated.splice(index, 1);
                      setFormData({ ...formData, coupons: updated });
                    }}
                    className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-1">
                      Coupon Code *
                    </label>
                    <input
                      type="text"
                      required
                      className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 uppercase"
                      placeholder="e.g. SAVE20"
                      value={coupon.code}
                      onChange={(e) => {
                        const updated = [...(formData.coupons || [])];
                        updated[index] = {
                          ...updated[index],
                          code: e.target.value.toUpperCase(),
                        };
                        setFormData({ ...formData, coupons: updated });
                      }}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-1">
                      Discount Type *
                    </label>
                    <select
                      className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                      value={coupon.type}
                      onChange={(e) => {
                        const updated = [...(formData.coupons || [])];
                        updated[index] = {
                          ...updated[index],
                          type: e.target.value as "percentage" | "fixed",
                        };
                        setFormData({ ...formData, coupons: updated });
                      }}
                    >
                      <option value="percentage">Percentage (%)</option>
                      <option value="fixed">Fixed Amount (₱)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-1">
                      Value *
                    </label>
                    <input
                      type="number"
                      min="0"
                      step={coupon.type === "percentage" ? "1" : "0.01"}
                      required
                      className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                      placeholder={coupon.type === "percentage" ? "10" : "50"}
                      value={coupon.value}
                      onChange={(e) => {
                        const updated = [...(formData.coupons || [])];
                        updated[index] = {
                          ...updated[index],
                          value: parseFloat(e.target.value) || 0,
                        };
                        setFormData({ ...formData, coupons: updated });
                      }}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-1">
                      Min. Order (₱)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                      placeholder="0"
                      value={coupon.minOrder}
                      onChange={(e) => {
                        const updated = [...(formData.coupons || [])];
                        updated[index] = {
                          ...updated[index],
                          minOrder: parseFloat(e.target.value) || 0,
                        };
                        setFormData({ ...formData, coupons: updated });
                      }}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-1">
                      Max Uses
                    </label>
                    <input
                      type="number"
                      min="0"
                      className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                      placeholder="Unlimited"
                      value={coupon.maxUses}
                      onChange={(e) => {
                        const updated = [...(formData.coupons || [])];
                        updated[index] = {
                          ...updated[index],
                          maxUses: parseInt(e.target.value) || 0,
                        };
                        setFormData({ ...formData, coupons: updated });
                      }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-1">
                      Expiration Date
                    </label>
                    <input
                      type="date"
                      className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                      value={coupon.expiresAt}
                      onChange={(e) => {
                        const updated = [...(formData.coupons || [])];
                        updated[index] = {
                          ...updated[index],
                          expiresAt: e.target.value,
                        };
                        setFormData({ ...formData, coupons: updated });
                      }}
                    />
                  </div>
                  <div className="flex items-end">
                    <div className="flex items-center justify-between w-full p-2 border border-border rounded-lg">
                      <span className="text-sm font-medium text-foreground">
                        Active
                      </span>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={coupon.isActive}
                          onChange={(e) => {
                            const updated = [...(formData.coupons || [])];
                            updated[index] = {
                              ...updated[index],
                              isActive: e.target.checked,
                            };
                            setFormData({ ...formData, coupons: updated });
                          }}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-primary/20 rounded-full dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-primary dark:peer-checked:bg-primary"></div>
                      </label>
                    </div>
                  </div>
                </div>

                {coupon.usedCount > 0 && (
                  <p className="text-xs text-muted-foreground">
                    Used {coupon.usedCount} / {coupon.maxUses || "∞"} times
                  </p>
                )}
              </div>
            ))}

            {/* Add Coupon Button */}
            <button
              type="button"
              onClick={() => {
                const newCoupon: Coupon = {
                  code: "",
                  type: "percentage",
                  value: 0,
                  minOrder: 0,
                  maxUses: 0,
                  usedCount: 0,
                  isActive: true,
                  expiresAt: "",
                };
                setFormData({
                  ...formData,
                  coupons: [...(formData.coupons || []), newCoupon],
                });
              }}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 border-2 border-dashed border-input rounded-lg text-muted-foreground hover:text-foreground hover:border-primary/50 hover:bg-muted/30 transition-all"
            >
              <Plus className="w-4 h-4" />
              Add Coupon
            </button>
          </div>
        );

      case "appearance":
        return (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Theme
              </label>
              <div className="grid grid-cols-3 gap-3">
                {["light", "dark", "auto"].map((theme) => (
                  <button
                    key={theme}
                    onClick={() => setFormData({ ...formData, theme })}
                    className={`p-4 border-2 rounded-lg transition-all ${
                      formData.theme === theme
                        ? "border-primary bg-primary/10"
                        : "border-border hover:border-primary/50"
                    }`}
                  >
                    <div className="text-center">
                      <div className="text-2xl mb-2">
                        {theme === "light"
                          ? "☀️"
                          : theme === "dark"
                            ? "🌙"
                            : "🔄"}
                      </div>
                      <p className="text-sm font-medium capitalize">{theme}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Primary Color
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="color"
                  className="w-20 h-10 rounded-lg border border-input cursor-pointer"
                  value={formData.primaryColor || "#3b82f6"}
                  onChange={(e) =>
                    setFormData({ ...formData, primaryColor: e.target.value })
                  }
                />
                <input
                  type="text"
                  className="flex-1 px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                  value={formData.primaryColor || "#3b82f6"}
                  onChange={(e) =>
                    setFormData({ ...formData, primaryColor: e.target.value })
                  }
                />
              </div>
            </div>

            <div className="flex items-center justify-between p-4 border border-border rounded-lg">
              <div>
                <h4 className="font-medium text-foreground">
                  Collapse Sidebar by Default
                </h4>
                <p className="text-sm text-muted-foreground">
                  Start with collapsed sidebar on login
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.sidebarCollapsed || false}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      sidebarCollapsed: e.target.checked,
                    })
                  }
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-primary/20 rounded-full dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-primary dark:peer-checked:bg-primary"></div>
              </label>
            </div>
          </div>
        );

      case "landing-stats":
        return (
          <div className="space-y-4">
            <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
              <p className="text-sm text-blue-900 dark:text-blue-100">
                <strong>Average Rating</strong> (from all reviews) and <strong>Products Created</strong> (total active products in catalog) are always computed from real data.
                The <strong>Happy Customers</strong> count defaults to registered user count ({totalCustomers.toLocaleString()}) — you can override it with any number.
              </p>
            </div>

            {trustStatsError && (
              <div className="rounded-lg border border-red-200 bg-red-50 dark:bg-red-900/20 dark:border-red-800 p-3 text-sm text-red-700 dark:text-red-200">
                {trustStatsError}
              </div>
            )}

            {trustStatsSaved && (
              <div className="rounded-lg border border-green-200 bg-green-50 dark:bg-green-900/20 dark:border-green-800 p-3 text-sm text-green-700 dark:text-green-200">
                Landing page stats updated.
              </div>
            )}

            {trustStatsLoading ? (
              <p className="text-sm text-muted-foreground">Loading...</p>
            ) : (
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1">
                    Happy Customers — Override Value
                  </label>
                  <input
                    type="number"
                    min="0"
                    className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                    placeholder={`Auto (${totalCustomers.toLocaleString()} registered users)`}
                    value={trustStatsForm.happy_customers}
                    onChange={(e) =>
                      setTrustStatsForm({ ...trustStatsForm, happy_customers: e.target.value })
                    }
                  />
                  <p className="text-xs text-muted-foreground mt-1">
                    Leave empty to use the real registered user count.
                  </p>
                </div>

                <div className="space-y-3">
                  <p className="text-sm font-medium text-foreground">Visibility</p>

                  {([
                    { key: "show_happy_customers", label: "Show Happy Customers card" },
                    { key: "show_average_rating", label: "Show Average Rating card" },
                    { key: "show_products_created", label: "Show Products Created card" },
                  ] as { key: keyof typeof trustStatsForm; label: string }[]).map(({ key, label }) => (
                    <div key={key} className="flex items-center justify-between p-3 border border-border rounded-lg">
                      <span className="text-sm text-foreground">{label}</span>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={trustStatsForm[key] as boolean}
                          onChange={(e) =>
                            setTrustStatsForm({ ...trustStatsForm, [key]: e.target.checked })
                          }
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-primary/20 rounded-full dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-primary dark:peer-checked:bg-primary"></div>
                      </label>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        );

      case "hero":
        return (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Select up to {HERO_CATEGORY_LIMIT} active categories to show in the right hero panel.
            </p>

            {heroSettingsError && (
              <div className="rounded-lg border border-red-200 bg-red-50 dark:bg-red-900/20 dark:border-red-800 p-3 text-sm text-red-700 dark:text-red-200">
                {heroSettingsError}
              </div>
            )}

            {heroSettingsSaved && (
              <div className="rounded-lg border border-green-200 bg-green-50 dark:bg-green-900/20 dark:border-green-800 p-3 text-sm text-green-700 dark:text-green-200">
                Hero panel categories updated.
              </div>
            )}

            {heroSettingsLoading ? (
              <p className="text-sm text-muted-foreground">Loading categories...</p>
            ) : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {heroCategories.map((category) => {
                    const isSelected = heroCategorySlugs.includes(category.slug);
                    const reachedLimit =
                      !isSelected && heroCategorySlugs.length >= HERO_CATEGORY_LIMIT;

                    return (
                      <button
                        key={category.slug}
                        type="button"
                        disabled={reachedLimit || heroSettingsSaving}
                        onClick={() => handleToggleHeroCategory(category.slug)}
                        className={`w-full px-4 py-3 rounded-lg border text-left transition-all flex items-center justify-between ${
                          isSelected
                            ? "border-primary bg-primary/10 text-foreground"
                            : "border-border hover:border-primary/60 text-foreground"
                        } ${reachedLimit ? "opacity-50 cursor-not-allowed" : ""}`}
                      >
                        <span className="font-medium text-sm">{category.name}</span>
                        {isSelected && <Check className="w-4 h-4 text-primary" />}
                      </button>
                    );
                  })}
                </div>

                <div className="text-xs text-muted-foreground">
                  {heroCategorySlugs.length}/{HERO_CATEGORY_LIMIT} selected
                </div>

                <div className="flex flex-wrap gap-2">
                  {heroCategorySlugs.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      No categories selected. The storefront will use fallback categories.
                    </p>
                  ) : (
                    heroCategorySlugs.map((slug, index) => {
                      const categoryName =
                        heroCategories.find((category) => category.slug === slug)
                          ?.name || slug;

                      return (
                        <span
                          key={slug}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-muted text-xs text-foreground"
                        >
                          {index + 1}. {categoryName}
                        </span>
                      );
                    })
                  )}
                </div>
              </>
            )}
          </div>
        );

      case "landing-theme":
        return (
          <div className="space-y-6">
            <div className="bg-gradient-to-r from-violet-50 to-purple-50 dark:from-violet-900/20 dark:to-purple-900/20 border border-violet-200 dark:border-violet-800 rounded-xl p-6">
              <div className="flex items-start gap-3">
                <Layout className="w-5 h-5 text-violet-600 dark:text-violet-400 mt-0.5" />
                <div>
                  <h3 className="font-semibold text-violet-900 dark:text-violet-100 mb-1">
                    Landing Page Theme
                  </h3>
                  <p className="text-sm text-violet-700 dark:text-violet-300">
                    Select a theme for your landing page background design
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[
                {
                  id: "default",
                  name: "Default",
                  description: "Clean design without decorations",
                  icon: <Home className="w-6 h-6" />,
                  color: "bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-800/50 dark:to-gray-900/50 border-gray-200 dark:border-gray-700",
                  textColor: "text-gray-700 dark:text-gray-300",
                  iconColor: "text-gray-600 dark:text-gray-400",
                },
                {
                  id: "christmas",
                  name: "Christmas",
                  description: "Festive snowflakes and decorations",
                  icon: <Sparkles className="w-6 h-6" />,
                  color: "bg-gradient-to-br from-red-50 to-rose-100 dark:from-red-900/20 dark:to-rose-900/30 border-red-200 dark:border-red-800",
                  textColor: "text-red-700 dark:text-red-300",
                  iconColor: "text-red-600 dark:text-red-400",
                },
                {
                  id: "new-year",
                  name: "New Year",
                  description: "Celebration lights and confetti",
                  icon: <Sparkles className="w-6 h-6" />,
                  color: "bg-gradient-to-br from-blue-50 to-indigo-100 dark:from-blue-900/20 dark:to-indigo-900/30 border-blue-200 dark:border-blue-800",
                  textColor: "text-blue-700 dark:text-blue-300",
                  iconColor: "text-blue-600 dark:text-blue-400",
                },
                {
                  id: "anniversary",
                  name: "Anniversary",
                  description: "Special celebration confetti",
                  icon: <Calendar className="w-6 h-6" />,
                  color: "bg-gradient-to-br from-amber-50 to-yellow-100 dark:from-amber-900/20 dark:to-yellow-900/30 border-amber-200 dark:border-amber-800",
                  textColor: "text-amber-700 dark:text-amber-300",
                  iconColor: "text-amber-600 dark:text-amber-400",
                },
                {
                  id: "custom",
                  name: "Custom",
                  description: "Upload your own background",
                  icon: <Upload className="w-6 h-6" />,
                  color: "bg-gradient-to-br from-gray-50 to-slate-100 dark:from-gray-800/50 dark:to-slate-900/50 border-gray-200 dark:border-gray-700",
                  textColor: "text-gray-700 dark:text-gray-300",
                  iconColor: "text-gray-600 dark:text-gray-400",
                },
              ].map((theme) => (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => setFormData({ ...formData, selectedTheme: theme.id })}
                  className={`group relative p-5 rounded-xl border-2 text-left transition-all duration-200 hover:shadow-lg ${
                    formData.selectedTheme === theme.id
                      ? `border-primary bg-primary/5 shadow-md ring-2 ring-primary/20`
                      : `${theme.color} hover:border-primary/50 hover:shadow-md`
                  }`}
                >
                  <div className={`mb-3 p-2 rounded-lg bg-white/50 dark:bg-black/20 ${theme.iconColor}`}>
                    {theme.icon}
                  </div>
                  <h4 className={`font-semibold mb-1 ${theme.textColor}`}>{theme.name}</h4>
                  <p className="text-xs text-muted-foreground">{theme.description}</p>
                  {formData.selectedTheme === theme.id && (
                    <div className="absolute top-3 right-3">
                      <div className="w-6 h-6 rounded-full bg-primary flex items-center justify-center">
                        <Check className="w-4 h-4 text-primary-foreground" />
                      </div>
                    </div>
                  )}
                </button>
              ))}
            </div>

            {formData.selectedTheme === "custom" && (
              <div className="space-y-4 pt-4 border-t border-border">
                <div>
                  <label className="block text-sm font-medium text-foreground mb-2">
                    Upload Custom Background
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        const reader = new FileReader();
                        reader.onloadend = () => {
                          setFormData({
                            ...formData,
                            customBackgroundImage: reader.result as string,
                          });
                        };
                        reader.readAsDataURL(file);
                      }
                    }}
                  />
                </div>

                {formData.customBackgroundImage && (
                  <div className="relative">
                    <img
                      src={formData.customBackgroundImage as string}
                      alt="Custom background preview"
                      className="w-full h-32 object-cover rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setFormData({ ...formData, customBackgroundImage: null })
                      }
                      className="absolute top-2 right-2 p-1.5 bg-red-500 text-white rounded-full hover:bg-red-600 transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="pt-4 border-t border-border">
              <button
                type="button"
                onClick={() => setShowThemeDates(!showThemeDates)}
                className="flex items-center gap-2 text-sm font-medium text-foreground hover:text-primary transition-colors"
              >
                {showThemeDates ? (
                  <>
                    <EyeOff className="w-4 h-4" />
                    Hide Theme Schedule Dates
                  </>
                ) : (
                  <>
                    <Eye className="w-4 h-4" />
                    Show Theme Schedule Dates
                  </>
                )}
              </button>

              {showThemeDates && (
                <div className="mt-4 space-y-4">
                  <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
                    <p className="text-sm text-blue-900 dark:text-blue-100">
                      Set dates for automatic theme activation. The theme will automatically switch to the scheduled theme on the specified date.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-foreground mb-2">
                        Christmas Theme Date
                      </label>
                      <input
                        type="date"
                        className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                        value={formData.christmasThemeDate || ""}
                        onChange={(e) =>
                          setFormData({ ...formData, christmasThemeDate: e.target.value })
                        }
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-foreground mb-2">
                        New Year Theme Date
                      </label>
                      <input
                        type="date"
                        className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                        value={formData.newYearThemeDate || ""}
                        onChange={(e) =>
                          setFormData({ ...formData, newYearThemeDate: e.target.value })
                        }
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-foreground mb-2">
                        Anniversary Theme Date
                      </label>
                      <input
                        type="date"
                        className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                        value={formData.anniversaryThemeDate || ""}
                        onChange={(e) =>
                          setFormData({ ...formData, anniversaryThemeDate: e.target.value })
                        }
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-foreground mb-2">
                        Custom Theme Date
                      </label>
                      <input
                        type="date"
                        className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                        value={formData.customThemeDate || ""}
                        onChange={(e) =>
                          setFormData({ ...formData, customThemeDate: e.target.value })
                        }
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        );

      case "banner-images":
        return (
          <div className="space-y-6">
            <div className="bg-gradient-to-r from-indigo-50 to-purple-50 dark:from-indigo-900/20 dark:to-purple-900/20 border border-indigo-200 dark:border-indigo-800 rounded-xl p-6">
              <div className="flex items-start gap-3">
                <Layout className="w-5 h-5 text-indigo-600 dark:text-indigo-400 mt-0.5" />
                <div>
                  <h3 className="font-semibold text-indigo-900 dark:text-indigo-100 mb-1">
                    Banner Images
                  </h3>
                  <p className="text-sm text-indigo-700 dark:text-indigo-300">
                    Upload and manage announcement banner images for product pages
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-6">
              {/* Upload Area */}
              <div>
                <label className="block text-sm font-medium text-foreground mb-3">
                  Upload Banner Image
                </label>
                <div
                  className="border-2 border-dashed border-input rounded-xl p-8 text-center hover:border-primary/50 hover:bg-primary/5 transition-all cursor-pointer"
                  onClick={() => document.getElementById('banner-upload')?.click()}
                >
                  <input
                    id="banner-upload"
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        setBannerUploading(true);
                        const reader = new FileReader();
                        reader.onloadend = () => {
                          const img = new Image();
                          img.onload = () => {
                            const width = img.naturalWidth;
                            const height = img.naturalHeight;
                            const aspectRatio = width / height;
                            const targetAspectRatio = 1920 / 256; // 7.5:1
                            const tolerance = 0.5; // Allow some tolerance
                            
                            if (Math.abs(aspectRatio - targetAspectRatio) > tolerance) {
                              addToast(
                                "Invalid image dimensions",
                                "error",
                                5000,
                                `Banner images should have a 7.5:1 aspect ratio (1920x256 pixels). Your image is ${width}x${height} pixels (${aspectRatio.toFixed(2)}:1). Please crop the image to the correct dimensions.`
                              );
                              setBannerUploading(false);
                              return;
                            }
                            
                            setBannerImages([...bannerImages, reader.result as string]);
                            setBannerUploading(false);
                            addToast("Image uploaded successfully", "success", 3000, "You can crop the image if needed.");
                          };
                          img.onerror = () => {
                            addToast("Failed to load image", "error", 3000, "Please try uploading a different image.");
                            setBannerUploading(false);
                          };
                          img.src = reader.result as string;
                        };
                        reader.readAsDataURL(file);
                      }
                    }}
                    disabled={bannerUploading}
                  />
                  <Upload className="w-12 h-12 mx-auto text-muted-foreground mb-3" />
                  <p className="text-sm text-foreground font-medium mb-1">
                    {bannerUploading ? "Uploading..." : "Click to upload or drag and drop"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Recommended: 1920x256 pixels (7.5:1 aspect ratio)
                  </p>
                </div>
              </div>

              {/* Banner Images Grid */}
              {bannerImages.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="text-sm font-medium text-foreground">
                      Uploaded Banners ({bannerImages.length})
                    </h4>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        if (confirm("Are you sure you want to delete all banner images?")) {
                          setBannerImages([]);
                        }
                      }}
                      className="text-destructive hover:text-destructive"
                    >
                      <Trash2 className="w-4 h-4 mr-2" />
                      Clear All
                    </Button>
                  </div>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {bannerImages.map((image, index) => (
                      <div
                        key={index}
                        className="group relative rounded-xl overflow-hidden border border-border hover:border-primary/50 transition-all shadow-sm hover:shadow-md"
                      >
                        <div className="aspect-[7.5:1] bg-muted">
                          <img
                            src={image}
                            alt={`Banner ${index + 1}`}
                            className="w-full h-full object-contain"
                          />
                        </div>
                        
                        {/* Overlay with actions */}
                        <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              setCropImageIndex(index);
                              setShowCropModal(true);
                            }}
                            className="p-2 bg-white/90 hover:bg-white rounded-lg transition-colors"
                            title="Crop image"
                          >
                            <Edit className="w-5 h-5 text-gray-800" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (confirm("Are you sure you want to delete this banner?")) {
                                setBannerImages(bannerImages.filter((_, i) => i !== index));
                              }
                            }}
                            className="p-2 bg-red-500 hover:bg-red-600 rounded-lg transition-colors"
                            title="Delete image"
                          >
                            <Trash2 className="w-5 h-5 text-white" />
                          </button>
                        </div>
                        
                        {/* Badge */}
                        <div className="absolute top-3 left-3 px-3 py-1 bg-primary text-white text-xs font-medium rounded-full shadow-lg">
                          #{index + 1}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  const renderCropModal = () => {
    if (!showCropModal) return null;

    const image = bannerImages[cropImageIndex];
    if (!image) return null;

    return (
      <div
        className="fixed inset-0 !m-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            setShowCropModal(false);
          }
        }}
      >
        <div
          className="bg-card rounded-2xl border border-border shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between p-6 border-b border-border">
            <div>
              <h2 className="text-xl font-semibold text-foreground">Crop Banner Image</h2>
              <p className="text-sm text-muted-foreground">Adjust the crop area for banner {cropImageIndex + 1}</p>
            </div>
            <button
              onClick={() => setShowCropModal(false)}
              className="size-8 rounded-lg hover:bg-muted transition-colors flex items-center justify-center text-muted-foreground hover:text-foreground"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-6 overflow-y-auto max-h-[calc(90vh-180px)]">
            <div className="relative w-full bg-muted rounded-lg overflow-hidden">
              <img
                src={image}
                alt={`Banner ${cropImageIndex + 1}`}
                className="w-full h-auto max-h-[500px] object-contain"
                ref={(img) => {
                  if (img) {
                    // Initialize crop area to match banner aspect ratio (7.5:1)
                    const imgWidth = img.naturalWidth;
                    const imgHeight = img.naturalHeight;
                    const bannerWidth = 1920;
                    const bannerHeight = 256;
                    const scale = Math.min(imgWidth / bannerWidth, imgHeight / bannerHeight);
                    const cropWidth = bannerWidth * scale;
                    const cropHeight = bannerHeight * scale;
                    const x = (imgWidth - cropWidth) / 2;
                    const y = (imgHeight - cropHeight) / 2;
                    setCropArea({ x, y, width: cropWidth, height: cropHeight });
                  }
                }}
              />
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="border-2 border-white border-dashed bg-white/20" style={{
                  width: `${(cropArea.width / 1920) * 100}%`,
                  height: `${(cropArea.height / 400) * 100}%`,
                  maxWidth: '100%',
                  maxHeight: '100%',
                }} />
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-foreground mb-2">
                  Width (px)
                </label>
                <input
                  type="number"
                  value={Math.round(cropArea.width)}
                  onChange={(e) => setCropArea({ ...cropArea, width: Number(e.target.value) })}
                  className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground mb-2">
                  Height (px)
                </label>
                <input
                  type="number"
                  value={Math.round(cropArea.height)}
                  onChange={(e) => setCropArea({ ...cropArea, height: Number(e.target.value) })}
                  className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>
            </div>

            <div className="mt-4 p-4 bg-muted rounded-lg">
              <p className="text-sm text-muted-foreground">
                <strong>Recommended banner size:</strong> 1920x256 pixels (7.5:1 aspect ratio)<br/>
                <strong>Mobile:</strong> 192px height<br/>
                <strong>Desktop:</strong> 256px height
              </p>
            </div>
          </div>

          <div className="flex gap-3 p-6 border-t border-border">
            <Button
              variant="outline"
              onClick={() => setShowCropModal(false)}
            >
              Cancel
            </Button>
            <Button
              onClick={() => {
                // Apply crop using canvas
                const canvas = document.createElement('canvas');
                const ctx = canvas.getContext('2d');
                const img = new Image();
                img.onload = () => {
                  canvas.width = cropArea.width;
                  canvas.height = cropArea.height;
                  ctx?.drawImage(img, cropArea.x, cropArea.y, cropArea.width, cropArea.height, 0, 0, cropArea.width, cropArea.height);
                  const croppedDataUrl = canvas.toDataURL('image/jpeg', 0.9);
                  const newBannerImages = [...bannerImages];
                  newBannerImages[cropImageIndex] = croppedDataUrl;
                  setBannerImages(newBannerImages);
                  setShowCropModal(false);
                  addToast("Image cropped successfully", "success", 3000, "Banner image has been cropped.");
                };
                img.src = image;
              }}
            >
              Apply Crop
            </Button>
          </div>
        </div>
      </div>
    );
  };

  const renderModal = () => {
    if (!activeModal) return null;

    const section = settingsGroups.flatMap((g) => g.items).find((s) => s.id === activeModal);
    const isHeroModal = activeModal === "hero";

    return (
      <div
        className="fixed inset-0 !m-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            setActiveModal(null);
          }
        }}
      >
        <div
          className="bg-card rounded-2xl border border-border shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between p-6 border-b border-border">
            <div className="flex items-center gap-3">
              <div
                className={`size-10 rounded-lg ${section?.bgColor} flex items-center justify-center`}
              >
                {section && (
                  <section.icon className={`w-5 h-5 ${section.color}`} />
                )}
              </div>
              <div>
                <h2 className="text-xl font-semibold text-foreground">
                  {section?.title}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {section?.description}
                </p>
              </div>
            </div>
            <button
              onClick={() => setActiveModal(null)}
              className="size-8 rounded-lg hover:bg-muted transition-colors flex items-center justify-center text-muted-foreground hover:text-foreground"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-6 overflow-y-auto max-h-[calc(90vh-180px)]">
            {renderModalContent()}
          </div>

          <div className="flex gap-3 p-6 border-t border-border">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => setActiveModal(null)}
            >
              Cancel
            </Button>
            <Button
              className="flex-1"
              onClick={async () => {
                if (isHeroModal) {
                  void handleSaveHeroCategories(true);
                  return;
                }
                if (activeModal === "landing-stats") {
                  void handleSaveTrustStats(true);
                  return;
                }
                if (activeModal === "landing-theme") {
                  void handleSaveLandingTheme(true);
                  return;
                }
                if (activeModal === "banner-images") {
                  try {
                    await apiService.admin.storefrontSettings.updateBannerImages(bannerImages);
                    addToast("Banner images saved successfully", "success", 3000, "Your banner images have been updated.");
                    setActiveModal(null);
                  } catch (error) {
                    console.error("Failed to save banner images", error);
                    addToast("Failed to save banner images", "error", 3000, "There was an error saving your banner images. Please try again.");
                  }
                  return;
                }
                if (activeModal) {
                  handleSave(activeModal as keyof SettingsData);
                }
              }}
              disabled={
                isHeroModal
                  ? heroSettingsLoading || heroSettingsSaving
                  : activeModal === "landing-stats"
                    ? trustStatsLoading || trustStatsSaving
                    : activeModal === "banner-images"
                      ? bannerUploading
                      : false
              }
            >
              <Save className="w-4 h-4 mr-2" />
              {isHeroModal
                ? heroSettingsSaving
                  ? "Saving..."
                  : "Save Hero Panel"
                : activeModal === "landing-stats"
                  ? trustStatsSaving
                    ? "Saving..."
                    : "Save Stats"
                  : activeModal === "banner-images"
                    ? bannerUploading
                      ? "Saving..."
                      : "Save Changes"
                  : "Save Changes"}
            </Button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <section className="bg-card/95 backdrop-blur-md rounded-2xl border border-border/50 shadow-xl overflow-hidden">
        <div className="p-8 border-b border-border/50 bg-gradient-to-r from-primary/5 to-transparent">
          <h2 className="text-2xl font-bold text-foreground flex items-center gap-3">
            <Settings className="w-6 h-6 text-primary" />
            Settings Management
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            Manage your store configuration and preferences
          </p>
        </div>

        <div className="p-6 space-y-6">
          {saved && (
            <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg p-4 flex items-center gap-3">
              <Check className="w-5 h-5 text-green-600" />
              <p className="text-sm text-green-900 dark:text-green-100 font-medium">
                Settings saved successfully!
              </p>
            </div>
          )}

          <div className="space-y-8">
            {settingsGroups.map((group) => (
              <div key={group.group}>
                <h3 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-4 flex items-center gap-2">
                  <span className="h-px flex-1 bg-border" />
                  {group.group}
                  <span className="h-px flex-1 bg-border" />
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {group.items.map((section) => {
                    const Icon = section.icon;
                    return (
                      <div
                        key={section.id}
                        className="bg-card rounded-xl border border-border p-6 hover:shadow-lg transition-all duration-200 cursor-pointer group"
                        onClick={() => handleOpenModal(section.id as ModalType)}
                      >
                        <div className="flex items-start justify-between mb-4">
                          <div
                            className={`size-12 rounded-xl ${section.bgColor} flex items-center justify-center group-hover:scale-110 transition-transform`}
                          >
                            <Icon className={`w-6 h-6 ${section.color}`} />
                          </div>
                          <Edit className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors" />
                        </div>
                        <h3 className="font-semibold text-foreground mb-2">
                          {section.title}
                        </h3>
                        <p className="text-sm text-muted-foreground">
                          {section.description}
                        </p>
                        <button className="mt-4 text-sm font-medium text-primary hover:underline">
                          Configure →
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Modal */}
      {renderModal()}
      {renderCropModal()}
    </div>
  );
}
