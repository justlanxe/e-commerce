import { useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  BarChart2,
  Calendar,
  Check,
  Eye,
  EyeOff,
  Globe,
  History,
  Home,
  Image as ImageIcon,
  Loader2,
  Megaphone,
  Palette,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Store,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "../../components/ui/button";
import { apiService } from "../../services/api";
import type {
  Category as ApiCategory,
  SampleDesign,
  StorefrontRevision,
  StorefrontSettingsResponse,
  TrustStatsOverrides,
} from "../../services/api";
import { useProducts } from "../../hooks/useProducts";
import PromotionsManager from "../../components/admin/PromotionsManager";
import { useToast } from "../../context/ToastContext";

const SAMPLE_DESIGN_LIMIT = 12;
const HERO_CATEGORY_LIMIT = 4;

const createEmptySample = (): SampleDesign => ({
  id: `sample-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  title: "",
  description: "",
  image_url: "",
  product_slug: "",
});

const THEME_OPTIONS = [
  {
    id: "default",
    name: "Default",
    description: "Clean design without decorations",
    icon: <Home className="w-6 h-6" />,
    color:
      "bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-800/50 dark:to-gray-900/50 border-gray-200 dark:border-gray-700",
    textColor: "text-gray-700 dark:text-gray-300",
    iconColor: "text-gray-600 dark:text-gray-400",
  },
  {
    id: "christmas",
    name: "Christmas",
    description: "Festive snowflakes and decorations",
    icon: <Sparkles className="w-6 h-6" />,
    color:
      "bg-gradient-to-br from-red-50 to-rose-100 dark:from-red-900/20 dark:to-rose-900/30 border-red-200 dark:border-red-800",
    textColor: "text-red-700 dark:text-red-300",
    iconColor: "text-red-600 dark:text-red-400",
  },
  {
    id: "new-year",
    name: "New Year",
    description: "Celebration lights and confetti",
    icon: <Sparkles className="w-6 h-6" />,
    color:
      "bg-gradient-to-br from-blue-50 to-indigo-100 dark:from-blue-900/20 dark:to-indigo-900/30 border-blue-200 dark:border-blue-800",
    textColor: "text-blue-700 dark:text-blue-300",
    iconColor: "text-blue-600 dark:text-blue-400",
  },
  {
    id: "anniversary",
    name: "Anniversary",
    description: "Special celebration confetti",
    icon: <Calendar className="w-6 h-6" />,
    color:
      "bg-gradient-to-br from-amber-50 to-yellow-100 dark:from-amber-900/20 dark:to-yellow-900/30 border-amber-200 dark:border-amber-800",
    textColor: "text-amber-700 dark:text-amber-300",
    iconColor: "text-amber-600 dark:text-amber-400",
  },
  {
    id: "custom",
    name: "Custom",
    description: "Upload your own background",
    icon: <Upload className="w-6 h-6" />,
    color:
      "bg-gradient-to-br from-gray-50 to-slate-100 dark:from-gray-800/50 dark:to-slate-900/50 border-gray-200 dark:border-gray-700",
    textColor: "text-gray-700 dark:text-gray-300",
    iconColor: "text-gray-600 dark:text-gray-400",
  },
];

const STOREFRONT_SECTIONS = [
  { id: "section-branding", label: "Branding & Hero" },
  { id: "section-hero-categories", label: "Hero Categories" },
  { id: "section-sample-designs", label: "Sample Designs" },
  { id: "section-homepage-stats", label: "Homepage Stats" },
  { id: "section-theme", label: "Theme" },
  { id: "section-promotions", label: "Promotions" },
];

const REVISION_SECTION_LABELS: Record<string, string> = {
  branding: "Branding & Hero",
  "hero-categories": "Hero Categories",
  "sample-designs": "Sample Designs",
  "homepage-stats": "Homepage Stats",
  theme: "Theme & Background",
  "theme-schedule": "Theme Schedule",
  restore: "Restore point",
};

interface SectionCardProps {
  id: string;
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  children: React.ReactNode;
  headerRight?: React.ReactNode;
}

function SectionCard({ id, icon, title, subtitle, children, headerRight }: SectionCardProps) {
  return (
    <div id={id} className="scroll-mt-16 rounded-2xl border border-border bg-card p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          {icon}
          <div>
            <h2 className="text-lg font-semibold text-foreground">{title}</h2>
            <p className="text-sm text-muted-foreground">{subtitle}</p>
          </div>
        </div>
        {headerRight}
      </div>
      {children}
    </div>
  );
}

export default function AdminStorefront() {
  const { addToast } = useToast();
  const queryClient = useQueryClient();
  const productsQuery = useProducts({ page_size: 100, ordering: "name" });
  const products = productsQuery.data ?? [];

  const [isLoading, setIsLoading] = useState(true);

  // Branding & hero copy
  const [siteName, setSiteName] = useState("");
  const [siteLogoUrl, setSiteLogoUrl] = useState("");
  const [heroHeadline, setHeroHeadline] = useState("");
  const [heroSubtitle, setHeroSubtitle] = useState("");
  const [savingBranding, setSavingBranding] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const [heroImageUrl, setHeroImageUrl] = useState("");
  const [uploadingHeroImage, setUploadingHeroImage] = useState(false);
  const heroImageInputRef = useRef<HTMLInputElement | null>(null);

  // Hero categories
  const [heroCategories, setHeroCategories] = useState<ApiCategory[]>([]);
  const [heroCategorySlugs, setHeroCategorySlugs] = useState<string[]>([]);
  const [savingHeroCategories, setSavingHeroCategories] = useState(false);

  // Sample designs
  const [samples, setSamples] = useState<SampleDesign[]>([]);
  const [savingSamples, setSavingSamples] = useState(false);
  const [uploadingSampleId, setUploadingSampleId] = useState<string | null>(null);
  const sampleInputRef = useRef<HTMLInputElement | null>(null);
  const pendingSampleIdRef = useRef<string | null>(null);

  // Trust stats
  const [totalCustomers, setTotalCustomers] = useState(0);
  const [trustStatsForm, setTrustStatsForm] = useState({
    show_happy_customers: true,
    show_average_rating: true,
    show_products_created: true,
    happy_customers: "",
  });
  const [savingTrustStats, setSavingTrustStats] = useState(false);

  // Theme
  const [selectedTheme, setSelectedTheme] = useState<string | null>(null);
  const [customBackgroundImage, setCustomBackgroundImage] = useState<string | null>(null);
  const [themeDates, setThemeDates] = useState({
    christmas: "",
    newYear: "",
    anniversary: "",
    custom: "",
  });
  const [showThemeDates, setShowThemeDates] = useState(false);
  const [savingTheme, setSavingTheme] = useState(false);

  // History
  const [showHistory, setShowHistory] = useState(false);
  const [revisions, setRevisions] = useState<StorefrontRevision[]>([]);
  const [loadingRevisions, setLoadingRevisions] = useState(false);
  const [restoringId, setRestoringId] = useState<number | null>(null);

  const applySettings = (settings: StorefrontSettingsResponse) => {
    setSiteName(settings.site_name);
    setSiteLogoUrl(settings.site_logo_url);
    setHeroHeadline(settings.hero_headline);
    setHeroSubtitle(settings.hero_subtitle);
    setHeroImageUrl(settings.hero_image_url);
    setSamples(settings.sample_designs);
    setHeroCategorySlugs(settings.hero_category_slugs);
    setTotalCustomers(settings.total_customers);
    setTrustStatsForm({
      show_happy_customers: settings.trust_stats_overrides.show_happy_customers,
      show_average_rating: settings.trust_stats_overrides.show_average_rating,
      show_products_created: settings.trust_stats_overrides.show_products_created,
      happy_customers:
        settings.trust_stats_overrides.happy_customers != null
          ? String(settings.trust_stats_overrides.happy_customers)
          : "",
    });
    setSelectedTheme(settings.landing_theme);
    setCustomBackgroundImage(settings.custom_background_image);
    setThemeDates({
      christmas: settings.christmas_theme_date || "",
      newYear: settings.new_year_theme_date || "",
      anniversary: settings.anniversary_theme_date || "",
      custom: settings.custom_theme_date || "",
    });
  };

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const [settings, categoriesData] = await Promise.all([
          apiService.admin.storefrontSettings.get(),
          apiService.getCategories().catch(() => [] as ApiCategory[]),
        ]);
        if (cancelled) return;
        applySettings(settings);
        setHeroCategories(
          categoriesData.filter((category) => category.is_active !== false),
        );
      } catch {
        if (!cancelled) {
          addToast("Failed to load storefront settings", "error");
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once on mount
  }, []);

  const refreshStorefrontCaches = () => {
    void queryClient.invalidateQueries({ queryKey: ["storefront-settings"] });
  };

  // --- Branding & hero copy ---

  const handleSaveBranding = async () => {
    setSavingBranding(true);
    try {
      const updated = await apiService.admin.storefrontSettings.updateBranding({
        site_name: siteName,
        site_logo_url: siteLogoUrl,
        hero_headline: heroHeadline,
        hero_subtitle: heroSubtitle,
        hero_image_url: heroImageUrl,
      });
      setSiteName(updated.site_name);
      setSiteLogoUrl(updated.site_logo_url);
      setHeroHeadline(updated.hero_headline);
      setHeroSubtitle(updated.hero_subtitle);
      setHeroImageUrl(updated.hero_image_url);
      refreshStorefrontCaches();
      addToast("Branding saved", "success");
    } catch {
      addToast("Failed to save branding", "error");
    } finally {
      setSavingBranding(false);
    }
  };

  const handleLogoFile = async (file: File | undefined) => {
    if (!file) return;
    setUploadingLogo(true);
    try {
      const result = await apiService.uploadProductAsset(file, "image");
      setSiteLogoUrl(result.asset_url || result.image_url || "");
      addToast("Logo uploaded — remember to save branding", "success");
    } catch {
      addToast("Failed to upload logo", "error");
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleHeroImageFile = async (file: File | undefined) => {
    if (!file) return;
    setUploadingHeroImage(true);
    try {
      const result = await apiService.uploadProductAsset(file, "image");
      setHeroImageUrl(result.asset_url || result.image_url || "");
      addToast("Hero image uploaded — remember to save branding", "success");
    } catch {
      addToast("Failed to upload hero image", "error");
    } finally {
      setUploadingHeroImage(false);
    }
  };

  // --- Hero categories ---

  const handleToggleHeroCategory = (slug: string) => {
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

  const handleSaveHeroCategories = async () => {
    setSavingHeroCategories(true);
    try {
      const payload =
        await apiService.admin.storefrontSettings.updateHeroCategories(
          heroCategorySlugs,
        );
      setHeroCategorySlugs(payload.hero_category_slugs);
      refreshStorefrontCaches();
      addToast("Hero panel categories saved", "success");
    } catch (error: unknown) {
      const responseData =
        error && typeof error === "object" && "response" in error
          ? (error as { response?: { data?: Record<string, unknown> } }).response?.data
          : undefined;
      const apiMessage =
        typeof responseData?.hero_category_slugs === "string"
          ? responseData.hero_category_slugs
          : null;
      addToast(apiMessage || "Failed to save hero panel categories", "error");
    } finally {
      setSavingHeroCategories(false);
    }
  };

  // --- Sample designs ---

  const handleSampleImageFile = async (file: File | undefined) => {
    const sampleId = pendingSampleIdRef.current;
    pendingSampleIdRef.current = null;
    if (!file || !sampleId) return;

    setUploadingSampleId(sampleId);
    try {
      const result = await apiService.uploadProductAsset(file, "image");
      const url = result.asset_url || result.image_url || "";
      setSamples((prev) =>
        prev.map((sample) =>
          sample.id === sampleId ? { ...sample, image_url: url } : sample,
        ),
      );
    } catch {
      addToast("Failed to upload sample image", "error");
    } finally {
      setUploadingSampleId(null);
    }
  };

  const updateSample = (id: string, patch: Partial<SampleDesign>) => {
    setSamples((prev) =>
      prev.map((sample) => (sample.id === id ? { ...sample, ...patch } : sample)),
    );
  };

  const moveSample = (index: number, direction: -1 | 1) => {
    setSamples((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) {
        return prev;
      }
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const handleSaveSamples = async () => {
    const incomplete = samples.find(
      (sample) => !sample.title.trim() || !sample.image_url.trim(),
    );
    if (incomplete) {
      addToast("Every sample design needs a title and an image", "error");
      return;
    }

    setSavingSamples(true);
    try {
      const updated =
        await apiService.admin.storefrontSettings.updateSampleDesigns(samples);
      setSamples(updated.sample_designs);
      refreshStorefrontCaches();
      addToast("Sample designs saved", "success");
    } catch {
      addToast("Failed to save sample designs", "error");
    } finally {
      setSavingSamples(false);
    }
  };

  // --- Trust stats ---

  const handleSaveTrustStats = async () => {
    setSavingTrustStats(true);
    try {
      const overrides: Partial<TrustStatsOverrides> = {
        show_happy_customers: trustStatsForm.show_happy_customers,
        show_average_rating: trustStatsForm.show_average_rating,
        show_products_created: trustStatsForm.show_products_created,
        happy_customers:
          trustStatsForm.happy_customers.trim() !== ""
            ? parseInt(trustStatsForm.happy_customers, 10)
            : null,
      };
      const data =
        await apiService.admin.storefrontSettings.updateTrustStats(overrides);
      setTotalCustomers(data.total_customers);
      const ov = data.trust_stats_overrides;
      setTrustStatsForm({
        show_happy_customers: ov.show_happy_customers,
        show_average_rating: ov.show_average_rating,
        show_products_created: ov.show_products_created,
        happy_customers:
          ov.happy_customers != null ? String(ov.happy_customers) : "",
      });
      refreshStorefrontCaches();
      addToast("Homepage stats saved", "success");
    } catch {
      addToast("Failed to save homepage stats", "error");
    } finally {
      setSavingTrustStats(false);
    }
  };

  // --- Theme ---

  const handleSaveTheme = async () => {
    setSavingTheme(true);
    try {
      // Empty strings clear the fields server-side.
      await apiService.admin.storefrontSettings.updateLandingTheme(
        selectedTheme || "",
        customBackgroundImage || "",
      );
      await apiService.admin.storefrontSettings.updateThemeDates({
        christmas_theme_date: themeDates.christmas,
        new_year_theme_date: themeDates.newYear,
        anniversary_theme_date: themeDates.anniversary,
        custom_theme_date: themeDates.custom,
      });

      refreshStorefrontCaches();
      addToast("Theme saved", "success", 3000, "Your landing page theme has been updated.");
    } catch {
      addToast("Failed to save theme", "error");
    } finally {
      setSavingTheme(false);
    }
  };

  // --- Reset to default ---

  const handleResetBranding = async () => {
    if (!confirm("Reset store name, logo, and hero copy to the built-in defaults?")) return;
    setSavingBranding(true);
    try {
      const updated = await apiService.admin.storefrontSettings.updateBranding({
        site_name: "",
        site_logo_url: "",
        hero_headline: "",
        hero_subtitle: "",
        hero_image_url: "",
      });
      setSiteName(updated.site_name);
      setSiteLogoUrl(updated.site_logo_url);
      setHeroHeadline(updated.hero_headline);
      setHeroSubtitle(updated.hero_subtitle);
      setHeroImageUrl(updated.hero_image_url);
      refreshStorefrontCaches();
      addToast("Branding reset to defaults", "success");
    } catch {
      addToast("Failed to reset branding", "error");
    } finally {
      setSavingBranding(false);
    }
  };

  const handleResetHeroCategories = async () => {
    if (!confirm("Clear the hero category selection? The storefront will fall back to the first active categories.")) return;
    setSavingHeroCategories(true);
    try {
      await apiService.admin.storefrontSettings.updateHeroCategories([]);
      setHeroCategorySlugs([]);
      refreshStorefrontCaches();
      addToast("Hero categories reset to defaults", "success");
    } catch {
      addToast("Failed to reset hero categories", "error");
    } finally {
      setSavingHeroCategories(false);
    }
  };

  const handleResetSamples = async () => {
    if (!confirm("Remove all sample designs? The showcase section will be hidden on the landing page.")) return;
    setSavingSamples(true);
    try {
      const updated =
        await apiService.admin.storefrontSettings.updateSampleDesigns([]);
      setSamples(updated.sample_designs);
      refreshStorefrontCaches();
      addToast("Sample designs cleared", "success");
    } catch {
      addToast("Failed to clear sample designs", "error");
    } finally {
      setSavingSamples(false);
    }
  };

  const handleResetTrustStats = async () => {
    if (!confirm("Reset homepage stats to automatic values with all cards visible?")) return;
    setSavingTrustStats(true);
    try {
      const data = await apiService.admin.storefrontSettings.updateTrustStats({
        show_happy_customers: true,
        show_average_rating: true,
        show_products_created: true,
        happy_customers: null,
      });
      setTotalCustomers(data.total_customers);
      setTrustStatsForm({
        show_happy_customers: true,
        show_average_rating: true,
        show_products_created: true,
        happy_customers: "",
      });
      refreshStorefrontCaches();
      addToast("Homepage stats reset to defaults", "success");
    } catch {
      addToast("Failed to reset homepage stats", "error");
    } finally {
      setSavingTrustStats(false);
    }
  };

  const handleResetTheme = async () => {
    if (!confirm("Reset the landing theme, custom background, and schedule dates?")) return;
    setSavingTheme(true);
    try {
      await apiService.admin.storefrontSettings.updateLandingTheme("", "");
      await apiService.admin.storefrontSettings.updateThemeDates({
        christmas_theme_date: "",
        new_year_theme_date: "",
        anniversary_theme_date: "",
        custom_theme_date: "",
      });
      setSelectedTheme(null);
      setCustomBackgroundImage(null);
      setThemeDates({ christmas: "", newYear: "", anniversary: "", custom: "" });
      refreshStorefrontCaches();
      addToast("Theme reset to defaults", "success");
    } catch {
      addToast("Failed to reset theme", "error");
    } finally {
      setSavingTheme(false);
    }
  };

  // --- History ---

  const loadRevisions = async () => {
    setLoadingRevisions(true);
    try {
      setRevisions(await apiService.admin.storefrontSettings.listRevisions());
    } catch {
      addToast("Failed to load history", "error");
    } finally {
      setLoadingRevisions(false);
    }
  };

  const handleOpenHistory = () => {
    setShowHistory(true);
    void loadRevisions();
  };

  const handleRestoreRevision = async (revision: StorefrontRevision) => {
    const label = REVISION_SECTION_LABELS[revision.section] || revision.section;
    if (!confirm(`Restore the storefront to the state saved before the "${label}" change? The current state is kept in history so you can undo this.`)) {
      return;
    }

    setRestoringId(revision.id);
    try {
      const updated =
        await apiService.admin.storefrontSettings.restoreRevision(revision.id);
      applySettings(updated);
      refreshStorefrontCaches();
      await loadRevisions();
      addToast("Storefront restored", "success", 3000, "The previous configuration has been applied.");
    } catch {
      addToast("Failed to restore this revision", "error");
    } finally {
      setRestoringId(null);
    }
  };

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };


  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24 text-muted-foreground">
        <Loader2 className="w-6 h-6 animate-spin mr-2" />
        Loading storefront settings...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Store className="w-6 h-6 text-primary" />
            Storefront
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Everything customers see on the public storefront — branding, landing
            page content, seasonal themes, and storefront promotions. Sections are
            ordered the way they appear on the homepage.
          </p>
        </div>
        <Button type="button" variant="outline" onClick={handleOpenHistory}>
          <History className="w-4 h-4" />
          History
        </Button>
      </div>

      {/* Quick section navigation */}
      <div className="sticky top-0 z-20 -mx-2 px-2 py-2 bg-background/95 backdrop-blur-sm border-b border-border/60">
        <div className="flex gap-2 overflow-x-auto">
          {STOREFRONT_SECTIONS.map((section) => (
            <button
              key={section.id}
              type="button"
              onClick={() => scrollToSection(section.id)}
              className="shrink-0 px-3.5 py-1.5 rounded-full border border-border bg-card text-xs font-semibold text-foreground hover:border-primary hover:text-primary transition-colors"
            >
              {section.label}
            </button>
          ))}
        </div>
      </div>

      {/* 1. Branding & hero copy */}
      <SectionCard
        id="section-branding"
        icon={<Store className="w-5 h-5 text-primary" />}
        title="Branding &amp; Hero"
        subtitle="Store name, logo, and the hero headline/subtitle"
      >
        <div className="grid grid-cols-1 lg:grid-cols-[auto_1fr] gap-6 items-start">
          <div className="space-y-2">
            <p className="text-sm font-medium text-foreground">Store logo</p>
            <div className="w-28 h-28 rounded-xl border border-dashed border-border bg-muted/30 flex items-center justify-center overflow-hidden">
              {siteLogoUrl ? (
                <img
                  src={siteLogoUrl}
                  alt="Store logo preview"
                  className="w-full h-full object-contain p-2"
                />
              ) : (
                <ImageIcon className="w-8 h-8 text-muted-foreground/50" />
              )}
            </div>
            <input
              ref={logoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(event) => {
                void handleLogoFile(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={uploadingLogo}
                onClick={() => logoInputRef.current?.click()}
              >
                {uploadingLogo ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Upload className="w-4 h-4" />
                )}
                Upload
              </Button>
              {siteLogoUrl && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setSiteLogoUrl("")}
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              )}
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-foreground mb-1.5">
                Store name
              </label>
              <input
                type="text"
                value={siteName}
                maxLength={120}
                onChange={(event) => setSiteName(event.target.value)}
                placeholder="KST Merchandising"
                className="w-full max-w-xl rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
              <p className="text-xs text-muted-foreground mt-1">
                Shown in the header, footer, and browser title. Leave empty to
                use the default.
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-1.5">
                Hero headline
              </label>
              <input
                type="text"
                value={heroHeadline}
                maxLength={200}
                onChange={(event) => setHeroHeadline(event.target.value)}
                placeholder="Make It Yours"
                className="w-full max-w-xl rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
              <p className="text-xs text-muted-foreground mt-1">
                The last word is highlighted in the brand color on the landing
                page.
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-1.5">
                Hero subtitle
              </label>
              <textarea
                value={heroSubtitle}
                maxLength={300}
                rows={2}
                onChange={(event) => setHeroSubtitle(event.target.value)}
                placeholder="Design personalized products that express your unique style..."
                className="w-full max-w-xl rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 resize-none"
              />
            </div>
          </div>
        </div>

        <div className="space-y-2 border-t border-border pt-6">
          <p className="text-sm font-medium text-foreground">Hero background image</p>
          <p className="text-xs text-muted-foreground">
            Fills the landing hero behind the headline. Use a wide, landscape
            photo — the left third sits under the text, so keep that area calm.
            Leave empty to use the built-in default.
          </p>
          <div className="w-full max-w-2xl aspect-video rounded-xl border border-dashed border-border bg-muted/30 flex items-center justify-center overflow-hidden">
            {heroImageUrl ? (
              <img
                src={heroImageUrl}
                alt="Hero background preview"
                className="w-full h-full object-cover"
              />
            ) : (
              <ImageIcon className="w-10 h-10 text-muted-foreground/50" />
            )}
          </div>
          <input
            ref={heroImageInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => {
              void handleHeroImageFile(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={uploadingHeroImage}
              onClick={() => heroImageInputRef.current?.click()}
            >
              {uploadingHeroImage ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              Upload
            </Button>
            {heroImageUrl && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setHeroImageUrl("")}
              >
                <Trash2 className="w-4 h-4" />
              </Button>
            )}
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-border pt-4">
          <Button
            type="button"
            variant="ghost"
            className="text-muted-foreground"
            onClick={() => void handleResetBranding()}
            disabled={savingBranding}
          >
            <RotateCcw className="w-4 h-4" />
            Reset to default
          </Button>
          <Button
            type="button"
            onClick={() => void handleSaveBranding()}
            disabled={savingBranding}
          >
            {savingBranding ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            Save Branding &amp; Hero
          </Button>
        </div>
      </SectionCard>

      {/* 2. Hero categories */}
      <SectionCard
        id="section-hero-categories"
        icon={<Globe className="w-5 h-5 text-primary" />}
        title="Hero Categories"
        subtitle={`Choose up to ${HERO_CATEGORY_LIMIT} categories featured in the homepage hero panel`}
        headerRight={
          <span className="text-xs text-muted-foreground">
            {heroCategorySlugs.length}/{HERO_CATEGORY_LIMIT} selected
          </span>
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {heroCategories.map((category) => {
            const isSelected = heroCategorySlugs.includes(category.slug);
            const reachedLimit =
              !isSelected && heroCategorySlugs.length >= HERO_CATEGORY_LIMIT;

            return (
              <button
                key={category.slug}
                type="button"
                disabled={reachedLimit || savingHeroCategories}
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

        <div className="flex flex-wrap gap-2">
          {heroCategorySlugs.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No categories selected. The storefront will use fallback categories.
            </p>
          ) : (
            heroCategorySlugs.map((slug, index) => {
              const categoryName =
                heroCategories.find((category) => category.slug === slug)?.name ||
                slug;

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

        <div className="flex justify-end gap-2 border-t border-border pt-4">
          <Button
            type="button"
            variant="ghost"
            className="text-muted-foreground"
            onClick={() => void handleResetHeroCategories()}
            disabled={savingHeroCategories}
          >
            <RotateCcw className="w-4 h-4" />
            Reset to default
          </Button>
          <Button
            type="button"
            onClick={() => void handleSaveHeroCategories()}
            disabled={savingHeroCategories}
          >
            {savingHeroCategories ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            Save Hero Categories
          </Button>
        </div>
      </SectionCard>

      {/* 3. Sample designs */}
      <SectionCard
        id="section-sample-designs"
        icon={<Palette className="w-5 h-5 text-primary" />}
        title="Sample Designs"
        subtitle="Finished designs showcased on actual products on the homepage"
        headerRight={
          <div className="flex items-center gap-3">
            <span className="text-xs text-muted-foreground">
              {samples.length}/{SAMPLE_DESIGN_LIMIT}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={samples.length >= SAMPLE_DESIGN_LIMIT}
              onClick={() => setSamples((prev) => [...prev, createEmptySample()])}
            >
              <Plus className="w-4 h-4" />
              Add Sample
            </Button>
          </div>
        }
      >
        <input
          ref={sampleInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(event) => {
            void handleSampleImageFile(event.target.files?.[0]);
            event.target.value = "";
          }}
        />

        {samples.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">
            No sample designs yet. Add one to start the landing page showcase.
          </div>
        ) : (
          <div className="space-y-4">
            {samples.map((sample, index) => (
              <div
                key={sample.id}
                className="rounded-xl border border-border bg-background p-4 grid grid-cols-1 md:grid-cols-[140px_1fr_auto] gap-4"
              >
                <div className="space-y-2">
                  <div className="w-[140px] h-[105px] rounded-lg border border-dashed border-border bg-muted/30 flex items-center justify-center overflow-hidden">
                    {sample.image_url ? (
                      <img
                        src={sample.image_url}
                        alt={sample.title || "Sample design"}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <ImageIcon className="w-7 h-7 text-muted-foreground/50" />
                    )}
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-[140px]"
                    disabled={uploadingSampleId === sample.id}
                    onClick={() => {
                      pendingSampleIdRef.current = sample.id;
                      sampleInputRef.current?.click();
                    }}
                  >
                    {uploadingSampleId === sample.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Upload className="w-4 h-4" />
                    )}
                    {sample.image_url ? "Replace" : "Upload"}
                  </Button>
                </div>

                <div className="space-y-3 min-w-0">
                  <input
                    type="text"
                    value={sample.title}
                    maxLength={120}
                    onChange={(event) =>
                      updateSample(sample.id, { title: event.target.value })
                    }
                    placeholder="Sample title (e.g. Family Name Chopping Board)"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                  />
                  <textarea
                    value={sample.description}
                    maxLength={300}
                    rows={2}
                    onChange={(event) =>
                      updateSample(sample.id, {
                        description: event.target.value,
                      })
                    }
                    placeholder="Short description shown under the title (optional)"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 resize-none"
                  />
                  <select
                    value={sample.product_slug}
                    onChange={(event) =>
                      updateSample(sample.id, {
                        product_slug: event.target.value,
                      })
                    }
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                  >
                    <option value="">No linked product</option>
                    {products.map((product) => (
                      <option key={product.id} value={product.slug}>
                        {product.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex md:flex-col gap-1.5 items-start">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={index === 0}
                    onClick={() => moveSample(index, -1)}
                    aria-label="Move up"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={index === samples.length - 1}
                    onClick={() => moveSample(index, 1)}
                    aria-label="Move down"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-red-500 hover:text-red-600"
                    onClick={() =>
                      setSamples((prev) =>
                        prev.filter((entry) => entry.id !== sample.id),
                      )
                    }
                    aria-label="Remove sample"
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="flex justify-end gap-2 border-t border-border pt-4">
          <Button
            type="button"
            variant="ghost"
            className="text-muted-foreground"
            onClick={() => void handleResetSamples()}
            disabled={savingSamples || uploadingSampleId !== null}
          >
            <RotateCcw className="w-4 h-4" />
            Clear all
          </Button>
          <Button
            type="button"
            onClick={() => void handleSaveSamples()}
            disabled={savingSamples || uploadingSampleId !== null}
          >
            {savingSamples ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            Save Sample Designs
          </Button>
        </div>
      </SectionCard>

      {/* 4. Homepage trust stats */}
      <SectionCard
        id="section-homepage-stats"
        icon={<BarChart2 className="w-5 h-5 text-primary" />}
        title="Homepage Stats"
        subtitle="Trust stats shown on the homepage (customers, rating, products)"
      >
        <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
          <p className="text-sm text-blue-900 dark:text-blue-100">
            <strong>Average Rating</strong> (from all reviews) and{" "}
            <strong>Products Created</strong> (total active products in catalog)
            are always computed from real data. The{" "}
            <strong>Happy Customers</strong> count defaults to registered user
            count ({totalCustomers.toLocaleString()}) — you can override it with
            any number.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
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
                setTrustStatsForm({
                  ...trustStatsForm,
                  happy_customers: e.target.value,
                })
              }
            />
            <p className="text-xs text-muted-foreground mt-1">
              Leave empty to use the real registered user count.
            </p>
          </div>

          <div className="space-y-3">
            <p className="text-sm font-medium text-foreground">Visibility</p>

            {(
              [
                { key: "show_happy_customers", label: "Show Happy Customers card" },
                { key: "show_average_rating", label: "Show Average Rating card" },
                { key: "show_products_created", label: "Show Products Created card" },
              ] as { key: keyof typeof trustStatsForm; label: string }[]
            ).map(({ key, label }) => (
              <div
                key={key}
                className="flex items-center justify-between p-3 border border-border rounded-lg"
              >
                <span className="text-sm text-foreground">{label}</span>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={trustStatsForm[key] as boolean}
                    onChange={(e) =>
                      setTrustStatsForm({
                        ...trustStatsForm,
                        [key]: e.target.checked,
                      })
                    }
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-primary/20 rounded-full dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-primary dark:peer-checked:bg-primary"></div>
                </label>
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-border pt-4">
          <Button
            type="button"
            variant="ghost"
            className="text-muted-foreground"
            onClick={() => void handleResetTrustStats()}
            disabled={savingTrustStats}
          >
            <RotateCcw className="w-4 h-4" />
            Reset to default
          </Button>
          <Button
            type="button"
            onClick={() => void handleSaveTrustStats()}
            disabled={savingTrustStats}
          >
            {savingTrustStats ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            Save Homepage Stats
          </Button>
        </div>
      </SectionCard>

      {/* 5. Theme & background */}
      <SectionCard
        id="section-theme"
        icon={<Sparkles className="w-5 h-5 text-primary" />}
        title="Theme &amp; Background"
        subtitle="Seasonal landing page decorations, custom backgrounds, and scheduling"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {THEME_OPTIONS.map((theme) => (
            <button
              key={theme.id}
              type="button"
              onClick={() => setSelectedTheme(theme.id)}
              className={`group relative p-5 rounded-xl border-2 text-left transition-all duration-200 hover:shadow-lg ${
                selectedTheme === theme.id
                  ? "border-primary bg-primary/5 shadow-md ring-2 ring-primary/20"
                  : `${theme.color} hover:border-primary/50 hover:shadow-md`
              }`}
            >
              <div
                className={`mb-3 p-2 rounded-lg bg-white/50 dark:bg-black/20 ${theme.iconColor}`}
              >
                {theme.icon}
              </div>
              <h4 className={`font-semibold mb-1 ${theme.textColor}`}>{theme.name}</h4>
              <p className="text-xs text-muted-foreground">{theme.description}</p>
              {selectedTheme === theme.id && (
                <div className="absolute top-3 right-3">
                  <div className="w-6 h-6 rounded-full bg-primary flex items-center justify-center">
                    <Check className="w-4 h-4 text-primary-foreground" />
                  </div>
                </div>
              )}
            </button>
          ))}
        </div>

        {selectedTheme === "custom" && (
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
                      setCustomBackgroundImage(reader.result as string);
                    };
                    reader.readAsDataURL(file);
                  }
                }}
              />
            </div>

            {customBackgroundImage && (
              <div className="relative">
                <img
                  src={customBackgroundImage}
                  alt="Custom background preview"
                  className="w-full h-32 object-cover rounded-lg"
                />
                <button
                  type="button"
                  onClick={() => setCustomBackgroundImage(null)}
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
                  Set dates for automatic theme activation. The theme will
                  automatically switch to the scheduled theme on the specified
                  date.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(
                  [
                    { key: "christmas", label: "Christmas Theme Date" },
                    { key: "newYear", label: "New Year Theme Date" },
                    { key: "anniversary", label: "Anniversary Theme Date" },
                    { key: "custom", label: "Custom Theme Date" },
                  ] as { key: keyof typeof themeDates; label: string }[]
                ).map(({ key, label }) => (
                  <div key={key}>
                    <label className="block text-sm font-medium text-foreground mb-2">
                      {label}
                    </label>
                    <input
                      type="date"
                      className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                      value={themeDates[key]}
                      onChange={(e) =>
                        setThemeDates({ ...themeDates, [key]: e.target.value })
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-border pt-4">
          <Button
            type="button"
            variant="ghost"
            className="text-muted-foreground"
            onClick={() => void handleResetTheme()}
            disabled={savingTheme}
          >
            <RotateCcw className="w-4 h-4" />
            Reset to default
          </Button>
          <Button
            type="button"
            onClick={() => void handleSaveTheme()}
            disabled={savingTheme}
          >
            {savingTheme ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            Save Theme
          </Button>
        </div>
      </SectionCard>

      {/* 6. Promotions */}
      <SectionCard
        id="section-promotions"
        icon={<Megaphone className="w-5 h-5 text-primary" />}
        title="Promotions"
        subtitle="Announcement bars and image banners, with scheduling and targeting"
      >
        <PromotionsManager categories={heroCategories} />
      </SectionCard>

      {/* History panel */}
      {showHistory && (
        <div
          className="fixed inset-0 !m-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowHistory(false);
            }
          }}
        >
          <div
            className="bg-card rounded-2xl border border-border shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-6 border-b border-border">
              <div>
                <h2 className="text-xl font-semibold text-foreground flex items-center gap-2">
                  <History className="w-5 h-5 text-primary" />
                  Configuration History
                </h2>
                <p className="text-sm text-muted-foreground mt-0.5">
                  Each entry is the state saved right before a change. Restoring
                  keeps the current state in history, so restores can be undone.
                  Promotions and custom backgrounds are not included.
                </p>
              </div>
              <button
                onClick={() => setShowHistory(false)}
                className="size-8 rounded-lg hover:bg-muted transition-colors flex items-center justify-center text-muted-foreground hover:text-foreground"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-2">
              {loadingRevisions ? (
                <div className="flex items-center justify-center py-10 text-muted-foreground">
                  <Loader2 className="w-5 h-5 animate-spin mr-2" />
                  Loading history...
                </div>
              ) : revisions.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
                  No history yet. A snapshot is taken automatically every time
                  you save a section.
                </div>
              ) : (
                revisions.map((revision) => (
                  <div
                    key={revision.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground">
                        {REVISION_SECTION_LABELS[revision.section] || revision.section || "Change"}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {new Date(revision.created_at).toLocaleString()}
                        {revision.saved_by_email ? ` — ${revision.saved_by_email}` : ""}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={restoringId !== null}
                      onClick={() => void handleRestoreRevision(revision)}
                    >
                      {restoringId === revision.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <RotateCcw className="w-4 h-4" />
                      )}
                      Restore
                    </Button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
