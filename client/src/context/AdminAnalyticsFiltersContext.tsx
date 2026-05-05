import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { AnalyticsGranularity, AnalyticsWeekStart } from "../types/admin";

export type AnalyticsDatePreset =
  | "today"
  | "last_7_days"
  | "last_30_days"
  | "this_month"
  | "last_month"
  | "this_year"
  | "last_year"
  | "custom";

export interface AnalyticsDateRange {
  startDate: string;
  endDate: string;
}

export interface AdminAnalyticsFiltersState {
  preset: AnalyticsDatePreset;
  customRange: AnalyticsDateRange | null;
  granularity: AnalyticsGranularity;
  compare: boolean;
  timezone: string;
  weekStart: AnalyticsWeekStart;
}

const DEFAULT_FILTERS: AdminAnalyticsFiltersState = {
  preset: "last_30_days",
  customRange: null,
  granularity: "day",
  compare: false,
  timezone: "Asia/Manila",
  weekStart: "monday",
};

interface AdminAnalyticsFiltersContextValue {
  filters: AdminAnalyticsFiltersState;
  setPreset: (preset: AnalyticsDatePreset) => void;
  setCustomRange: (range: AnalyticsDateRange | null) => void;
  setGranularity: (granularity: AnalyticsGranularity) => void;
  setCompare: (compare: boolean) => void;
  setTimezone: (timezone: string) => void;
  setWeekStart: (weekStart: AnalyticsWeekStart) => void;
  resetFilters: () => void;
}

const AdminAnalyticsFiltersContext =
  createContext<AdminAnalyticsFiltersContextValue | null>(null);

const toIsoDate = (value: Date) => {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const startOfMonth = (value: Date) => new Date(value.getFullYear(), value.getMonth(), 1);

const endOfMonth = (value: Date) =>
  new Date(value.getFullYear(), value.getMonth() + 1, 0);

const startOfYear = (value: Date) => new Date(value.getFullYear(), 0, 1);

const shiftDays = (value: Date, days: number) => {
  const result = new Date(value);
  result.setDate(result.getDate() + days);
  return result;
};

const normalizeDateRange = (range: AnalyticsDateRange | null): AnalyticsDateRange | null => {
  if (!range) {
    return null;
  }

  const { startDate, endDate } = range;
  if (!startDate || !endDate) {
    return range;
  }

  if (startDate <= endDate) {
    return range;
  }

  return {
    startDate: endDate,
    endDate: startDate,
  };
};

// eslint-disable-next-line react-refresh/only-export-components
export const resolvePresetDateRange = (
  preset: AnalyticsDatePreset,
  customRange: AnalyticsDateRange | null,
  now = new Date(),
): AnalyticsDateRange => {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  switch (preset) {
    case "today":
      return { startDate: toIsoDate(today), endDate: toIsoDate(today) };
    case "last_7_days": {
      const start = shiftDays(today, -6);
      return { startDate: toIsoDate(start), endDate: toIsoDate(today) };
    }
    case "last_30_days": {
      const start = shiftDays(today, -29);
      return { startDate: toIsoDate(start), endDate: toIsoDate(today) };
    }
    case "this_month": {
      const start = startOfMonth(today);
      return { startDate: toIsoDate(start), endDate: toIsoDate(today) };
    }
    case "last_month": {
      const previousMonthDay = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      return {
        startDate: toIsoDate(startOfMonth(previousMonthDay)),
        endDate: toIsoDate(endOfMonth(previousMonthDay)),
      };
    }
    case "this_year": {
      const start = startOfYear(today);
      return { startDate: toIsoDate(start), endDate: toIsoDate(today) };
    }
    case "last_year": {
      const previousYear = today.getFullYear() - 1;
      const start = new Date(previousYear, 0, 1);
      const end = new Date(previousYear, 11, 31);
      return { startDate: toIsoDate(start), endDate: toIsoDate(end) };
    }
    case "custom":
      if (customRange?.startDate && customRange?.endDate) {
        return customRange;
      }
      return { startDate: toIsoDate(today), endDate: toIsoDate(today) };
    default:
      return { startDate: toIsoDate(today), endDate: toIsoDate(today) };
  }
};

// eslint-disable-next-line react-refresh/only-export-components
export const analyticsFiltersToQueryParams = (
  state: AdminAnalyticsFiltersState,
): URLSearchParams => {
  const params = new URLSearchParams();
  params.set("preset", state.preset);
  params.set("granularity", state.granularity);
  params.set("compare", String(state.compare));
  params.set("timezone", state.timezone);
  params.set("week_start", state.weekStart);

  if (state.customRange?.startDate) {
    params.set("custom_start", state.customRange.startDate);
  }
  if (state.customRange?.endDate) {
    params.set("custom_end", state.customRange.endDate);
  }

  return params;
};

const isValidPreset = (value: string): value is AnalyticsDatePreset =>
  [
    "today",
    "last_7_days",
    "last_30_days",
    "this_month",
    "last_month",
    "this_year",
    "last_year",
    "custom",
  ].includes(value);

const isValidGranularity = (value: string): value is AnalyticsGranularity =>
  ["day", "week", "month", "year"].includes(value);

const isValidWeekStart = (value: string): value is AnalyticsWeekStart =>
  ["monday", "sunday"].includes(value);

// eslint-disable-next-line react-refresh/only-export-components
export const analyticsFiltersFromQueryParams = (
  params: URLSearchParams,
): AdminAnalyticsFiltersState => {
  const presetParam = params.get("preset") || "";
  const granularityParam = params.get("granularity") || "";
  const compareParam = params.get("compare") || "false";
  const timezoneParam = params.get("timezone") || ANALYTICS_DEFAULT_TIMEZONE;
  const weekStartParam = params.get("week_start") || "monday";
  const customStart = params.get("custom_start") || "";
  const customEnd = params.get("custom_end") || "";

  return {
    preset: isValidPreset(presetParam) ? presetParam : DEFAULT_FILTERS.preset,
    granularity: isValidGranularity(granularityParam)
      ? granularityParam
      : DEFAULT_FILTERS.granularity,
    compare: compareParam === "true",
    timezone: timezoneParam,
    weekStart: isValidWeekStart(weekStartParam)
      ? weekStartParam
      : DEFAULT_FILTERS.weekStart,
    customRange:
      customStart && customEnd
        ? {
            startDate: customStart,
            endDate: customEnd,
          }
        : null,
  };
};

const ANALYTICS_DEFAULT_TIMEZONE = DEFAULT_FILTERS.timezone;

export function AdminAnalyticsFiltersProvider({ children }: { children: ReactNode }) {
  const [filters, setFilters] = useState<AdminAnalyticsFiltersState>(DEFAULT_FILTERS);

  const setPreset = useCallback((preset: AnalyticsDatePreset) => {
    setFilters((prev) => ({
      ...prev,
      preset,
    }));
  }, []);

  const setCustomRange = useCallback((range: AnalyticsDateRange | null) => {
    setFilters((prev) => ({
      ...prev,
      customRange: normalizeDateRange(range),
    }));
  }, []);

  const setGranularity = useCallback((granularity: AnalyticsGranularity) => {
    setFilters((prev) => ({
      ...prev,
      granularity,
    }));
  }, []);

  const setCompare = useCallback((compare: boolean) => {
    setFilters((prev) => ({
      ...prev,
      compare,
    }));
  }, []);

  const setTimezone = useCallback((timezone: string) => {
    setFilters((prev) => ({
      ...prev,
      timezone,
    }));
  }, []);

  const setWeekStart = useCallback((weekStart: AnalyticsWeekStart) => {
    setFilters((prev) => ({
      ...prev,
      weekStart,
    }));
  }, []);

  const resetFilters = useCallback(() => {
    setFilters(DEFAULT_FILTERS);
  }, []);

  const value = useMemo(
    () => ({
      filters,
      setPreset,
      setCustomRange,
      setGranularity,
      setCompare,
      setTimezone,
      setWeekStart,
      resetFilters,
    }),
    [
      filters,
      setPreset,
      setCustomRange,
      setGranularity,
      setCompare,
      setTimezone,
      setWeekStart,
      resetFilters,
    ],
  );

  return (
    <AdminAnalyticsFiltersContext.Provider value={value}>
      {children}
    </AdminAnalyticsFiltersContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAdminAnalyticsFilters() {
  const context = useContext(AdminAnalyticsFiltersContext);
  if (!context) {
    throw new Error(
      "useAdminAnalyticsFilters must be used within AdminAnalyticsFiltersProvider",
    );
  }
  return context;
}
