import { TrendingDown, TrendingUp } from "lucide-react";
import { cn } from "../../lib/utils";

interface MiniTrendChartProps {
  points: number[];
  change?: number;
  label?: string;
  compact?: boolean;
  showMeta?: boolean;
  className?: string;
}

function normalizePoints(points: number[]) {
  if (!points.length) {
    return [0, 0, 0, 0, 0, 0];
  }

  const max = Math.max(...points);
  const min = Math.min(...points);
  const range = max - min || 1;

  return points.map((point) => (point - min) / range);
}

export function MiniTrendChart({
  points,
  change,
  label = "from last period",
  compact = false,
  showMeta = true,
  className,
}: MiniTrendChartProps) {
  const normalized = normalizePoints(points);
  const width = compact ? 56 : 68;
  const height = compact ? 18 : 22;
  const strokeColor =
    change !== undefined && change < 0
      ? "text-red-500"
      : change !== undefined && change > 0
        ? "text-emerald-500"
        : "text-muted-foreground";

  const polylinePoints = normalized
    .map((value, index) => {
      const x = (index / Math.max(normalized.length - 1, 1)) * width;
      const y = height - value * (height - 2) - 1;
      return `${x},${y}`;
    })
    .join(" ");

  const isPositive = (change ?? 0) > 0;
  const isNegative = (change ?? 0) < 0;

  return (
    <div className={cn("space-y-1 flex flex-col items-end", className)}>
      <div className="flex justify-end">
        <svg
          width={width}
          height={height}
          className={cn("opacity-80", strokeColor)}
          role="img"
          aria-label="Metric trend"
        >
          <polyline
            points={polylinePoints}
            fill="none"
            stroke="currentColor"
            strokeWidth={compact ? 1.5 : 1.7}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>

      {showMeta && change !== undefined ? (
        <div
          className={cn(
            "flex items-center gap-2",
            compact ? "justify-end" : "justify-start",
          )}
        >
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-medium",
              compact ? "text-[10px]" : "text-xs",
              isPositive &&
                "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-700/40 dark:bg-emerald-900/20 dark:text-emerald-300",
              isNegative &&
                "border-red-200 bg-red-50 text-red-700 dark:border-red-700/40 dark:bg-red-900/20 dark:text-red-300",
              !isPositive &&
                !isNegative &&
                "border-border bg-muted/30 text-muted-foreground",
            )}
          >
            {isPositive ? <TrendingUp className="h-3 w-3" /> : null}
            {isNegative ? <TrendingDown className="h-3 w-3" /> : null}
            {change > 0 ? "+" : ""}
            {change.toFixed(1)}%
          </span>
          <span className={cn("text-muted-foreground", compact ? "text-[10px]" : "text-xs")}>
            {label}
          </span>
        </div>
      ) : null}
    </div>
  );
}
