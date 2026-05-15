import { useState } from "react";
import { Search, Filter, X } from "lucide-react";

// ─── Types ──────────────────────────────────────────────────────────────────

export interface FilterRow {
  key: string;
  label: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
  /** The "no-filter" value, defaults to "" */
  resetValue?: string;
}

export interface AdminSearchFilterBarProps {
  /** Search input value */
  searchQuery: string;
  onSearchChange: (query: string) => void;
  searchPlaceholder?: string;

  /** Filter rows rendered inside the collapsible panel */
  filters: FilterRow[];

  /** Extra element rendered to the right of the search & filter toggle (e.g. refresh button) */
  trailing?: React.ReactNode;

  /** Label above the search bar (e.g. "Product Health Scorecard") */
  title?: string;
  titleIcon?: React.ReactNode;
  /** Small count badge next to title */
  countLabel?: string;
}

// ─── Component ──────────────────────────────────────────────────────────────

export default function AdminSearchFilterBar({
  searchQuery,
  onSearchChange,
  searchPlaceholder = "Search…",
  filters,
  trailing,
  title,
  titleIcon,
  countLabel,
}: AdminSearchFilterBarProps) {
  const [showFilters, setShowFilters] = useState(false);

  const hasActiveFilters = filters.some(
    (f) => f.value !== (f.resetValue ?? ""),
  );
  const isHighlighted = showFilters || hasActiveFilters;

  const handleClearAll = () => {
    onSearchChange("");
    for (const f of filters) {
      f.onChange(f.resetValue ?? "");
    }
  };

  return (
    <>
      {/* Bar */}
      <div className="px-4 py-3 border-b bg-muted/10 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        {title && (
          <div className="flex items-center gap-2">
            {titleIcon}
            <h3 className="text-sm font-semibold text-foreground">{title}</h3>
            {countLabel && (
              <span className="text-xs text-muted-foreground">
                ({countLabel})
              </span>
            )}
          </div>
        )}

        <div className="flex items-center gap-2">
          {/* Search */}
          <div className="relative flex-1 md:w-56">
            <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full pl-9 pr-3 py-2 text-xs border border-input rounded-lg bg-background focus:border-primary focus:ring-1 focus:ring-primary/20 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full hover:bg-muted text-muted-foreground"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Filter Toggle */}
          <button
            type="button"
            onClick={() => setShowFilters((prev) => !prev)}
            className={`p-2 rounded-lg border transition-colors ${
              isHighlighted
                ? "border-primary bg-primary/10 text-primary"
                : "border-input text-muted-foreground hover:text-foreground hover:border-foreground/20"
            }`}
            title="Toggle filters"
          >
            <Filter className="w-3.5 h-3.5" />
          </button>

          {trailing}
        </div>
      </div>

      {/* Collapsible Filter Panel */}
      {showFilters && (
        <div className="px-4 py-2.5 border-b bg-muted/5 space-y-2">
          {filters.map((row) => (
            <div key={row.key} className="flex items-center gap-2">
              <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wide shrink-0 w-24">
                {row.label}
              </span>
              <div className="flex items-center gap-1.5 flex-wrap">
                {row.options.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() =>
                      row.onChange(
                        row.value === opt.value
                          ? (row.resetValue ?? "")
                          : opt.value,
                      )
                    }
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                      row.value === opt.value
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-transparent bg-muted/50 text-muted-foreground hover:text-foreground hover:bg-muted"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          ))}

          {/* Active filters summary */}
          {(hasActiveFilters || searchQuery) && (
            <div className="flex items-center gap-2 pt-0.5">
              <span className="text-[11px] text-muted-foreground">
                Active filters:
              </span>
              {filters
                .filter((f) => f.value !== (f.resetValue ?? ""))
                .map((f) => {
                  const label = f.options.find(
                    (o) => o.value === f.value,
                  )?.label;
                  return (
                    <span
                      key={f.key}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[11px] font-medium"
                    >
                      {label}
                      <button
                        type="button"
                        onClick={() => f.onChange(f.resetValue ?? "")}
                        className="hover:text-foreground"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </span>
                  );
                })}
              <button
                type="button"
                onClick={handleClearAll}
                className="text-[11px] text-muted-foreground hover:text-foreground underline"
              >
                Clear all
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
