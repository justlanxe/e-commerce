import { useEffect, useRef, useState } from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import type { SalesData } from "../../types/admin";

interface SalesChartProps {
  data: SalesData[];
  showRevenueData?: boolean;
}

interface TooltipProps {
  active?: boolean;
  payload?: Array<{ value: number; dataKey: string; color: string }>;
  label?: string;
  showRevenueData?: boolean;
}

const currencyFormatter = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  maximumFractionDigits: 2,
});

const CustomTooltip = ({
  active,
  payload,
  label,
  showRevenueData = true,
}: TooltipProps) => {
  if (active && payload && payload.length && label) {
    const salesPoint = payload.find((item) => item.dataKey === "sales");
    const revenuePoint = payload.find((item) => item.dataKey === "revenue");

    const formatLabel = (value: string) => {
      const parts = value.split("-");
      if (parts.length === 2) {
        const d = new Date(Number(parts[0]), Number(parts[1]) - 1, 1);
        return d.toLocaleDateString("en-US", { month: "long", year: "numeric" });
      }
      return new Date(value).toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
      });
    };

    return (
      <div className="bg-card/95 backdrop-blur-md border border-border/50 rounded-xl shadow-xl p-4">
        <p className="text-sm font-semibold text-foreground mb-3">
          {formatLabel(label)}
        </p>
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-blue-500"></div>
              <span className="text-xs font-medium text-muted-foreground">
                Sales
              </span>
            </div>
            <span className="text-sm font-bold text-blue-600">
              {typeof salesPoint?.value === "number"
                ? salesPoint.value.toLocaleString()
                : 0}
            </span>
          </div>
          {showRevenueData ? (
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-green-500"></div>
                <span className="text-xs font-medium text-muted-foreground">
                  Revenue
                </span>
              </div>
              <span className="text-sm font-bold text-green-600">
                {typeof revenuePoint?.value === "number"
                  ? currencyFormatter.format(revenuePoint.value)
                  : currencyFormatter.format(0)}
              </span>
            </div>
          ) : null}
        </div>
      </div>
    );
  }
  return null;
};

export function SalesChart({ data, showRevenueData = true }: SalesChartProps) {
  const chartContainerRef = useRef<HTMLDivElement | null>(null);
  const [chartSize, setChartSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const container = chartContainerRef.current;
    if (!container) {
      return;
    }

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) {
        return;
      }

      const nextWidth = Math.floor(entry.contentRect.width);
      const nextHeight = Math.floor(entry.contentRect.height);

      if (nextWidth > 0 && nextHeight > 0) {
        setChartSize({ width: nextWidth, height: nextHeight });
      }
    });

    resizeObserver.observe(container);
    return () => resizeObserver.disconnect();
  }, []);

  const isMonthlyData = data.length > 0 && /^\d{4}-\d{2}$/.test(data[0].date);

  const parseDateKey = (value: string) => {
    const monthMatch = /^(\d{4})-(\d{2})$/.exec(value);
    if (monthMatch) {
      return new Date(Number(monthMatch[1]), Number(monthMatch[2]) - 1, 1);
    }

    const dayMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (dayMatch) {
      return new Date(Number(dayMatch[1]), Number(dayMatch[2]) - 1, Number(dayMatch[3]));
    }

    return new Date(value);
  };

  const chartData = [...data]
    .filter((item) => !Number.isNaN(parseDateKey(item.date).getTime()))
    .sort((a, b) => parseDateKey(a.date).getTime() - parseDateKey(b.date).getTime());

  const firstDate = chartData.length ? parseDateKey(chartData[0].date) : null;
  const lastDate = chartData.length
    ? parseDateKey(chartData[chartData.length - 1].date)
    : null;
  const dateRangeInDays =
    firstDate && lastDate
      ? Math.max(
          1,
          Math.round(
            (lastDate.getTime() - firstDate.getTime()) / (1000 * 60 * 60 * 24),
          ),
        )
      : 1;

  const formatXAxisTick = (value: string) => {
    if (isMonthlyData) {
      const parts = value.split("-");
      const d = new Date(Number(parts[0]), Number(parts[1]) - 1, 1);
      return d.toLocaleDateString("en-US", { month: "short", year: "2-digit" });
    }

    const parsed = parseDateKey(value);
    if (Number.isNaN(parsed.getTime())) {
      return value;
    }

    if (dateRangeInDays <= 7) {
      return parsed.toLocaleDateString("en-US", { weekday: "short" });
    }

    if (dateRangeInDays <= 45) {
      return parsed.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      });
    }

    if (dateRangeInDays <= 370) {
      return parsed.toLocaleDateString("en-US", { month: "short" });
    }

    return parsed.toLocaleDateString("en-US", {
      month: "short",
      year: "2-digit",
    });
  };

  const compactNumberFormatter = new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
  });

  const phpCompactFormatter = (value: number) => {
    return `₱${compactNumberFormatter.format(value)}`;
  };

  const targetTickCount =
    chartSize.width > 0
      ? chartSize.width < 520
        ? 4
        : chartSize.width < 900
          ? 6
          : 8
      : 6;
  const xTickInterval =
    chartData.length > targetTickCount
      ? Math.max(1, Math.ceil(chartData.length / targetTickCount) - 1)
      : 0;
  const useAngledTicks =
    chartSize.width > 0 && chartSize.width < 520 && chartData.length > 6;
  const hideRevenueAxis = chartSize.width > 0 && chartSize.width < 420;

  const hasMeasuredSize = chartSize.width > 0 && chartSize.height > 0;

  return (
    <div className="h-full bg-card/95 backdrop-blur-md rounded-2xl border border-border/50 p-5 sm:p-8 shadow-xl hover:shadow-2xl transition-all duration-300 flex flex-col">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6 sm:mb-8">
        <div className="space-y-1">
          <h3 className="text-2xl font-bold text-foreground flex items-center gap-3">
            <div className="w-2 h-2 bg-primary rounded-full"></div>
            Sales Analytics
          </h3>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Track your monthly sales performance and revenue trends
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-blue-500"></div>
            <span className="text-xs font-medium text-muted-foreground tracking-wide">
              Sales
            </span>
          </div>
          {showRevenueData ? (
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-green-500"></div>
              <span className="text-xs font-medium text-muted-foreground tracking-wide">
                Revenue
              </span>
            </div>
          ) : null}
        </div>
      </div>

      <div
        ref={chartContainerRef}
        className="w-full min-w-0 flex-1 min-h-[17rem] sm:min-h-[19rem]"
      >
        {hasMeasuredSize ? (
          <AreaChart
            width={Math.max(chartSize.width, 280)}
            height={Math.max(chartSize.height, 240)}
            data={chartData}
            margin={{ top: 10, right: 18, left: 6, bottom: useAngledTicks ? 34 : 10 }}
          >
            <defs>
              <linearGradient id="salesGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="revenueGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
            <XAxis
              dataKey="date"
              className="text-xs text-muted-foreground"
              axisLine={false}
              tickLine={false}
              tickFormatter={formatXAxisTick}
              interval={xTickInterval}
              minTickGap={useAngledTicks ? 8 : 24}
              tickMargin={useAngledTicks ? 14 : 10}
              angle={useAngledTicks ? -28 : 0}
              textAnchor={useAngledTicks ? "end" : "middle"}
              height={useAngledTicks ? 56 : 30}
            />
            <YAxis
              yAxisId="sales"
              className="text-xs text-muted-foreground"
              axisLine={false}
              tickLine={false}
              domain={[0, "dataMax + 5"]}
              tickFormatter={(value: number) => compactNumberFormatter.format(value)}
              width={44}
            />
            <YAxis
              yAxisId="revenue"
              orientation="right"
              className="text-xs text-muted-foreground"
              axisLine={false}
              tickLine={false}
              domain={[0, "dataMax + 100"]}
              tickFormatter={(value: number) => phpCompactFormatter(value)}
              width={52}
              hide={hideRevenueAxis || !showRevenueData}
            />
            <Tooltip content={<CustomTooltip showRevenueData={showRevenueData} />} />
            <Area
              type="monotone"
              yAxisId="sales"
              dataKey="sales"
              stroke="#3b82f6"
              strokeWidth={2}
              fillOpacity={1}
              fill="url(#salesGradient)"
            />
            {showRevenueData ? (
              <Area
                type="monotone"
                yAxisId="revenue"
                dataKey="revenue"
                stroke="#10b981"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#revenueGradient)"
              />
            ) : null}
          </AreaChart>
        ) : (
          <div className="w-full h-full min-h-[14rem] rounded-xl bg-muted/30 animate-pulse" />
        )}
      </div>
    </div>
  );
}
