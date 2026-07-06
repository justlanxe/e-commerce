import { useEffect, useMemo, useRef, useState } from "react";
import { Search, Shapes, X, ChevronDown, Lock } from "lucide-react";
import { apiService } from "../../services/api";
import type {
  DesignElementSource,
  IconProviderInfo,
  ProviderIconSearchResult,
} from "../../services/api";
import { useToast } from "../../context/ToastContext";
import { useAuth } from "../../context/AuthContext";

interface AddElementModalProps {
  isOpen: boolean;
  onClose: () => void;
  onElementSaved?: () => void;
}

const buildIconifySvgUrl = (iconifyIcon: string, colorHex: string): string => {
  const normalized = iconifyIcon.replace(":", "/");
  return `https://api.iconify.design/${normalized}.svg?width=512&height=512&color=${encodeURIComponent(colorHex)}`;
};

const ICONIFY_SEARCH_URL = "https://api.iconify.design/search";

/**
 * Keeps only monochrome icons (recolorable via the color picker) and drops
 * multi-color sets (emoji-style collections like twemoji/noto/openmoji, which
 * ignore the color param). Iconify's search response tags each matched
 * collection with `palette: true` for multi-color sets.
 */
const filterMonochromeIcons = (
  icons: string[],
  collections: Record<string, { palette?: boolean }>,
): string[] =>
  icons.filter((iconId) => {
    const prefix = iconId.split(":")[0];
    return collections[prefix]?.palette !== true;
  });

const POPULAR_ICONIFY_ICONS = [
  "mdi:heart", "mdi:heart-outline", "mdi:star", "mdi:star-outline",
  "mdi:fire", "mdi:leaf", "mdi:flower", "mdi:flower-outline",
  "mdi:crown", "mdi:crown-outline", "mdi:waves", "mdi:sparkles",
  "mdi:knife", "mdi:silverware-fork-knife", "mdi:coffee", "mdi:cupcake",
  "mdi:chef-hat", "mdi:hexagon-outline", "mdi:octagon-outline",
  "mdi:seal-variant", "mdi:star-circle-outline", "mdi:bookmark-box-outline",
  "mdi:paw", "mdi:trophy", "mdi:medal", "mdi:music",
  "mdi:palette", "mdi:cake", "mdi:gift", "mdi:balloon",
];

// The popular grid is all "mdi:" icons - seed the collection-name lookup with
// it so tooltips read nicely before the admin has run a real search.
const DEFAULT_ICONIFY_COLLECTIONS: Record<string, { name?: string }> = {
  mdi: { name: "Material Design Icons" },
};

/** A single normalized selection regardless of which provider it came from. */
interface SelectedIcon {
  iconRef: string;
  previewUrl: string;
  label?: string;
}

const FALLBACK_PROVIDERS: IconProviderInfo[] = [
  { key: "iconify", label: "Iconify", client_side: true, configured: true, recolorable: true },
];

export function AddElementModal({
  isOpen,
  onClose,
  onElementSaved,
}: AddElementModalProps) {
  const { addToast } = useToast();
  const { user } = useAuth();

  const [providers, setProviders] = useState<IconProviderInfo[]>(FALLBACK_PROVIDERS);
  const [activeProvider, setActiveProvider] = useState<DesignElementSource>("iconify");

  const [name, setName] = useState("");
  const [selected, setSelected] = useState<SelectedIcon | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [iconifyResults, setIconifyResults] = useState<string[] | null>(null);
  const [iconifyCollections, setIconifyCollections] = useState<Record<string, { name?: string }>>(DEFAULT_ICONIFY_COLLECTIONS);
  const [collectionFilter, setCollectionFilter] = useState<string | null>(null);
  const [hiddenColoredCount, setHiddenColoredCount] = useState(0);
  const [providerResults, setProviderResults] = useState<ProviderIconSearchResult[] | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [showManualInput, setShowManualInput] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const isAdmin = Boolean(user?.isAdmin);
  const activeProviderInfo = providers.find((p) => p.key === activeProvider) ?? FALLBACK_PROVIDERS[0];

  useEffect(() => {
    if (!isOpen) return;
    apiService.designElements
      .listProviders()
      .then((list) => {
        if (list.length > 0) setProviders(list);
      })
      .catch(() => {
        // Keep the built-in fallback (Iconify only) if this admin-only lookup fails.
      });
  }, [isOpen]);

  const previewUrl = useMemo(() => {
    if (!selected) return "";
    if (activeProvider === "iconify") {
      return buildIconifySvgUrl(selected.iconRef, "#d4d4d8");
    }
    return selected.previewUrl;
  }, [selected, activeProvider]);

  useEffect(() => {
    if (!isOpen) {
      setName("");
      setSelected(null);
      setSearchQuery("");
      setIconifyResults(null);
      setIconifyCollections(DEFAULT_ICONIFY_COLLECTIONS);
      setCollectionFilter(null);
      setHiddenColoredCount(0);
      setProviderResults(null);
      setIsSearching(false);
      setSearchError(null);
      setShowManualInput(false);
      setIsSaving(false);
      setActiveProvider("iconify");
    }
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [isOpen, activeProvider]);

  const doSearch = async (provider: DesignElementSource, query: string) => {
    const trimmed = query.trim();
    if (!trimmed) {
      setIconifyResults(null);
      setIconifyCollections(DEFAULT_ICONIFY_COLLECTIONS);
      setCollectionFilter(null);
      setHiddenColoredCount(0);
      setProviderResults(null);
      setIsSearching(false);
      setSearchError(null);
      return;
    }

    setIsSearching(true);
    setSearchError(null);
    try {
      if (provider === "iconify") {
        const url = `${ICONIFY_SEARCH_URL}?query=${encodeURIComponent(trimmed)}&limit=60`;
        const response = await fetch(url);
        if (!response.ok) throw new Error("Search failed");
        const data: {
          icons: string[];
          collections?: Record<string, { palette?: boolean; name?: string }>;
        } = await response.json();
        const rawIcons = data.icons ?? [];
        const collections = data.collections ?? {};
        const filtered = filterMonochromeIcons(rawIcons, collections);
        setIconifyResults(filtered);
        setIconifyCollections(collections);
        setCollectionFilter(null);
        setHiddenColoredCount(rawIcons.length - filtered.length);
      } else {
        const results = await apiService.designElements.searchProviderIcons(provider, trimmed);
        setProviderResults(results);
      }
    } catch (error) {
      if (provider === "iconify") {
        setIconifyResults([]);
      } else {
        setProviderResults([]);
        const backendMessage =
          error && typeof error === "object" && "response" in error
            ? (error as { response?: { data?: { error?: string } } }).response?.data?.error
            : null;
        setSearchError(backendMessage || "Search failed. Please try again.");
      }
    } finally {
      setIsSearching(false);
    }
  };

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => void doSearch(activeProvider, value), 300);
  };

  const handleProviderChange = (provider: IconProviderInfo) => {
    if (!provider.configured) return;
    setActiveProvider(provider.key);
    setSelected(null);
    setSearchQuery("");
    setIconifyResults(null);
    setIconifyCollections({});
    setCollectionFilter(null);
    setHiddenColoredCount(0);
    setProviderResults(null);
    setSearchError(null);
    setShowManualInput(false);
  };

  const selectIconifyIcon = (iconId: string) => {
    setSelected({ iconRef: iconId, previewUrl: buildIconifySvgUrl(iconId, "#d4d4d8") });
    const iconName = iconId.split(":").slice(1).join(":");
    const label = iconName
      .replace(/[-_]/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());
    if (!name.trim()) {
      setName(label);
    }
  };

  const selectProviderIcon = (result: ProviderIconSearchResult) => {
    setSelected({ iconRef: result.id, previewUrl: result.preview_url, label: result.label });
    if (!name.trim() && result.label) {
      setName(result.label.replace(/\b\w/g, (c) => c.toUpperCase()));
    }
  };

  const iconifyCollectionChips = useMemo(() => {
    if (!iconifyResults || iconifyResults.length === 0) return [];
    const counts = new Map<string, number>();
    for (const iconId of iconifyResults) {
      const prefix = iconId.split(":")[0];
      counts.set(prefix, (counts.get(prefix) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([prefix, count]) => ({ prefix, count, name: iconifyCollections[prefix]?.name || prefix }))
      .sort((a, b) => b.count - a.count);
  }, [iconifyResults, iconifyCollections]);

  const visibleIconifyResults = useMemo(() => {
    const base = iconifyResults ?? [];
    if (!collectionFilter) return base;
    return base.filter((iconId) => iconId.startsWith(`${collectionFilter}:`));
  }, [iconifyResults, collectionFilter]);

  const displayedIconifyIcons = searchQuery.trim() ? visibleIconifyResults : POPULAR_ICONIFY_ICONS;

  const formatIconLabel = (iconId: string): string =>
    iconId
      .split(":")
      .slice(1)
      .join(":")
      .replace(/[-_]/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());

  const formatIconTitle = (iconId: string): string => {
    const prefix = iconId.split(":")[0];
    const collectionName = iconifyCollections[prefix]?.name || prefix;
    return `${formatIconLabel(iconId)} — ${collectionName}`;
  };

  if (!isOpen) return null;

  const handleSave = async () => {
    if (!isAdmin) {
      addToast("Only admin accounts can add elements.", "error");
      return;
    }

    const resolvedName = name.trim();
    if (!resolvedName) {
      addToast("Element name is required.", "warning");
      return;
    }

    if (!selected?.iconRef.trim()) {
      addToast("Please select or enter an icon.", "warning");
      return;
    }

    setIsSaving(true);
    try {
      await apiService.designElements.create({
        name: resolvedName,
        source: activeProvider,
        icon_ref: selected.iconRef.trim(),
        preview_url: activeProvider === "iconify" ? undefined : selected.previewUrl,
        is_active: true,
      });

      addToast(`Saved element "${resolvedName}".`, "success");
      onElementSaved?.();
      onClose();
    } catch (error) {
      console.error("Failed to save element:", error);
      const backendErrorMessage = (() => {
        if (!error || typeof error !== "object") return null;
        const response = (error as { response?: { data?: unknown } }).response;
        const data = response?.data;
        if (!data || typeof data !== "object") return null;

        if (
          "detail" in (data as Record<string, unknown>) &&
          typeof (data as { detail?: unknown }).detail === "string"
        ) {
          return (data as { detail: string }).detail;
        }

        const entries = Object.entries(data as Record<string, unknown>);
        for (const [, value] of entries) {
          if (typeof value === "string") return value;
          if (Array.isArray(value) && value.length > 0 && typeof value[0] === "string") {
            return value[0];
          }
        }

        return null;
      })();

      addToast(backendErrorMessage || "Failed to save element. Please try again.", "error");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 !m-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-2xl border border-border bg-card shadow-2xl">
        <div className="flex items-start justify-between border-b border-border px-6 py-5">
          <div>
            <h2 className="text-xl font-bold text-foreground">Add Element</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {activeProvider === "iconify"
                ? "Search 200,000+ monochrome icons across 150+ open-source icon sets."
                : `Search ${activeProviderInfo.label} and pick a graphic for your element library.`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            aria-label="Close add element modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Provider tabs (only shown once more than one source is configured) */}
        {providers.length > 1 && (
        <div className="flex items-center gap-1 border-b border-border px-6 pt-3">
          {providers.map((provider) => {
            const isActive = provider.key === activeProvider;
            return (
              <button
                key={provider.key}
                type="button"
                onClick={() => handleProviderChange(provider)}
                disabled={!provider.configured}
                title={
                  provider.configured
                    ? provider.label
                    : `Add an API key for ${provider.label} in server .env to enable this source`
                }
                className={[
                  "inline-flex items-center gap-1.5 rounded-t-lg border-b-2 px-3 py-2 text-sm font-medium transition-colors",
                  isActive
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                  !provider.configured ? "cursor-not-allowed opacity-40" : "",
                ].join(" ")}
              >
                {!provider.configured && <Lock className="h-3 w-3" />}
                {provider.label}
              </button>
            );
          })}
        </div>
        )}

        <div className="space-y-5 p-6">
          {/* Element name */}
          <label className="space-y-1 text-sm">
            <span className="font-medium text-foreground">Element Name</span>
            <input
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Heart Outline"
              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none transition focus:border-primary focus:ring-1 focus:ring-primary"
            />
          </label>

          {/* Icon search */}
          <div className="space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(event) => handleSearchChange(event.target.value)}
                placeholder={`Search ${activeProviderInfo.label}... (e.g. heart, star, coffee)`}
                className="w-full rounded-lg border border-input bg-background pl-9 pr-9 py-2 text-sm outline-none transition focus:border-primary focus:ring-1 focus:ring-primary"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => handleSearchChange("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground transition hover:bg-muted hover:text-foreground"
                  aria-label="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {isSearching && (
              <p className="text-xs text-muted-foreground">Searching icons...</p>
            )}

            {searchError && (
              <p className="text-xs text-red-500">{searchError}</p>
            )}

            {activeProvider === "iconify" && searchQuery.trim() && !isSearching && iconifyResults?.length === 0 && (
              <p className="text-xs text-muted-foreground">
                No icons found for &quot;{searchQuery}&quot;. Try a different keyword.
              </p>
            )}

            {activeProvider === "iconify" && searchQuery.trim() && !isSearching && iconifyResults && iconifyResults.length > 0 && (
              <p className="text-xs text-muted-foreground">
                {visibleIconifyResults.length} icon{visibleIconifyResults.length !== 1 ? "s" : ""} found
                {!collectionFilter && iconifyCollectionChips.length > 1 && ` across ${iconifyCollectionChips.length} icon sets`}
                {hiddenColoredCount > 0 && ` (${hiddenColoredCount} colored icon${hiddenColoredCount !== 1 ? "s" : ""} hidden)`}
              </p>
            )}

            {activeProvider === "iconify" && searchQuery.trim() && iconifyCollectionChips.length > 1 && (
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setCollectionFilter(null)}
                  className={[
                    "rounded-full border px-2.5 py-1 text-xs font-medium transition",
                    !collectionFilter
                      ? "border-primary bg-primary/10 text-foreground"
                      : "border-border text-muted-foreground hover:text-foreground",
                  ].join(" ")}
                >
                  All ({iconifyResults?.length ?? 0})
                </button>
                {iconifyCollectionChips.map((chip) => (
                  <button
                    key={chip.prefix}
                    type="button"
                    onClick={() => setCollectionFilter(chip.prefix)}
                    title={chip.name}
                    className={[
                      "rounded-full border px-2.5 py-1 text-xs font-medium transition",
                      collectionFilter === chip.prefix
                        ? "border-primary bg-primary/10 text-foreground"
                        : "border-border text-muted-foreground hover:text-foreground",
                    ].join(" ")}
                  >
                    {chip.name} ({chip.count})
                  </button>
                ))}
              </div>
            )}

            {activeProvider !== "iconify" && searchQuery.trim() && !isSearching && !searchError && providerResults?.length === 0 && (
              <p className="text-xs text-muted-foreground">
                No icons found for &quot;{searchQuery}&quot;. Try a different keyword.
              </p>
            )}

            {activeProvider !== "iconify" && searchQuery.trim() && !isSearching && providerResults && providerResults.length > 0 && (
              <p className="text-xs text-muted-foreground">
                {providerResults.length} icon{providerResults.length !== 1 ? "s" : ""} found
              </p>
            )}

            {activeProvider === "iconify" && !searchQuery.trim() && (
              <p className="text-xs font-medium text-muted-foreground">Popular Icons</p>
            )}

            {/* Icon grid */}
            <div className="max-h-64 overflow-y-auto rounded-xl border border-border bg-muted/30 p-3">
              {activeProvider === "iconify" ? (
                displayedIconifyIcons.length > 0 ? (
                  <div className="grid grid-cols-8 gap-2 sm:grid-cols-10 md:grid-cols-12">
                    {displayedIconifyIcons.map((iconId) => {
                      const isSelected = selected?.iconRef === iconId;
                      return (
                        <button
                          key={iconId}
                          type="button"
                          onClick={() => selectIconifyIcon(iconId)}
                          title={formatIconTitle(iconId)}
                          className={[
                            "flex aspect-square items-center justify-center rounded-lg border p-1.5 transition-all",
                            isSelected
                              ? "border-primary bg-primary/10 ring-2 ring-primary/30 shadow-sm"
                              : "border-transparent hover:border-border hover:bg-background",
                          ].join(" ")}
                        >
                          <img
                            src={buildIconifySvgUrl(iconId, "#71717a")}
                            alt={iconId}
                            className="h-full w-full object-contain"
                          />
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  !searchQuery.trim() && (
                    <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
                      <Shapes className="mb-2 h-8 w-8" />
                      <p className="text-sm">Start typing to search icons</p>
                    </div>
                  )
                )
              ) : (providerResults ?? []).length > 0 ? (
                <div className="grid grid-cols-8 gap-2 sm:grid-cols-10 md:grid-cols-12">
                  {(providerResults ?? []).map((result) => {
                    const isSelected = selected?.iconRef === result.id;
                    return (
                      <button
                        key={result.id}
                        type="button"
                        onClick={() => selectProviderIcon(result)}
                        title={result.label || result.id}
                        className={[
                          "flex aspect-square items-center justify-center rounded-lg border p-1.5 transition-all",
                          isSelected
                            ? "border-primary bg-primary/10 ring-2 ring-primary/30 shadow-sm"
                            : "border-transparent hover:border-border hover:bg-background",
                        ].join(" ")}
                      >
                        <img
                          src={result.preview_url}
                          alt={result.label || result.id}
                          className="h-full w-full object-contain"
                        />
                      </button>
                    );
                  })}
                </div>
              ) : (
                !searchQuery.trim() && (
                  <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
                    <Shapes className="mb-2 h-8 w-8" />
                    <p className="text-sm">Start typing to search {activeProviderInfo.label}</p>
                  </div>
                )
              )}
            </div>

            {/* Selected icon preview */}
            {selected && (
              <div className="flex items-center gap-3 rounded-xl border border-border bg-muted/30 p-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-background">
                  <img
                    src={previewUrl}
                    alt={selected.label || selected.iconRef}
                    className="h-6 w-6 object-contain"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground truncate">
                    {selected.label || selected.iconRef}
                  </p>
                  {!activeProviderInfo.recolorable && (
                    <p className="text-xs text-muted-foreground">
                      This source doesn&apos;t support recoloring after import.
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="rounded-md p-1 text-muted-foreground transition hover:bg-background hover:text-foreground"
                  title="Clear selection"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Manual input toggle (Iconify only - other providers are ID-based via search) */}
            {activeProvider === "iconify" && (
              <>
                <button
                  type="button"
                  onClick={() => setShowManualInput(!showManualInput)}
                  className="inline-flex items-center gap-1 text-xs text-muted-foreground transition hover:text-foreground"
                >
                  <ChevronDown className={`h-3 w-3 transition ${showManualInput ? "rotate-180" : ""}`} />
                  {showManualInput ? "Hide manual icon ID entry" : "Or type an icon ID directly"}
                </button>

                {showManualInput && (
                  <label className="space-y-1 text-sm">
                    <span className="font-medium text-foreground">Icon ID</span>
                    <input
                      type="text"
                      value={activeProvider === "iconify" ? (selected?.iconRef ?? "") : ""}
                      onChange={(event) =>
                        setSelected(
                          event.target.value
                            ? { iconRef: event.target.value, previewUrl: buildIconifySvgUrl(event.target.value, "#d4d4d8") }
                            : null,
                        )
                      }
                      placeholder="mdi:heart"
                      className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none transition focus:border-primary focus:ring-1 focus:ring-primary"
                    />
                    <span className="text-xs text-muted-foreground">
                      Format: collection:name (e.g., mdi:heart, ic:round-star)
                    </span>
                  </label>
                )}
              </>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-border px-6 py-4">
          {activeProvider === "iconify" ? (
            <a
              href="https://iconify.design"
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-muted-foreground transition hover:text-foreground hover:underline"
            >
              Icons powered by Iconify
            </a>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-input px-4 py-2 text-sm font-medium text-foreground transition hover:bg-muted"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={isSaving || !selected?.iconRef.trim()}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-60 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-100"
          >
            {isSaving ? "Saving..." : "Save Element"}
          </button>
          </div>
        </div>
      </div>
    </div>
  );
}
