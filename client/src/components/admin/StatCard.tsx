import React, { useEffect, useState } from "react";
import { cn } from "../../lib/utils";
import { ChevronRight, TrendingUp, TrendingDown } from "lucide-react";
import "./StatCard.css";

interface StatCardProps {
  title: string;
  value: string | number;
  change?: number;
  changeLabel?: string;
  icon: React.ReactNode;
  className?: string;
  onClick?: () => void;
  clickable?: boolean;
  sparklineData?: number[];
  subtitle?: string;
  loading?: boolean;
}

export function StatCard({
  title,
  value,
  change,
  changeLabel,
  icon,
  className,
  onClick,
  clickable = true,
  sparklineData = [],
  subtitle,
  loading = false,
}: StatCardProps) {
  const isPositive = change && change > 0;
  const isNegative = change && change < 0;
  const [animatedValue, setAnimatedValue] = useState(0);
  const [isHovered, setIsHovered] = useState(false);

  // Animated counter effect
  useEffect(() => {
    if (typeof value === "number") {
      const duration = 1500;
      const steps = 60;
      const increment = value / steps;
      let current = 0;
      const timer = setInterval(() => {
        current += increment;
        if (current >= value) {
          current = value;
          clearInterval(timer);
        }
        setAnimatedValue(Math.floor(current));
      }, duration / steps);
      return () => clearInterval(timer);
    }
  }, [value]);

  const displayValue =
    typeof value === "number" ? animatedValue.toLocaleString() : value;

  const parseNumericValue = (input: string | number): number => {
    if (typeof input === "number") {
      return input;
    }

    const normalized = input.replace(/[^0-9.-]/g, "");
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : 0;
  };

  const createTrendSparkline = (
    currentValue: number,
    percentChange?: number,
  ): number[] => {
    const points = 7;
    const current = Math.max(0, currentValue);

    if (!Number.isFinite(current) || current <= 0) {
      return Array.from({ length: points }, (_, index) => index + 1);
    }

    const changeRatio = (percentChange ?? 0) / 100;
    const previous =
      changeRatio > -1
        ? current / (1 + changeRatio)
        : current * 0.5;

    const result: number[] = [];
    for (let i = 0; i < points; i++) {
      const progress = i / (points - 1);
      const easedProgress = progress * progress * (3 - 2 * progress);
      const baseline = previous + (current - previous) * easedProgress;

      const amplitude = Math.max(current, previous) * 0.05;
      const wave = Math.sin(progress * Math.PI * 2) * amplitude;
      result.push(Math.max(0, baseline + wave));
    }

    result[points - 1] = current;
    return result;
  };

  const resolvedSparklineData =
    sparklineData.length > 0
      ? sparklineData
      : createTrendSparkline(parseNumericValue(value), change);

  // Simple sparkline component
  const Sparkline = ({ data }: { data: number[] }) => {
    if (!data || data.length === 0) return null;

    const max = Math.max(...data);
    const min = Math.min(...data);
    const range = max - min || 1;

    const points = data
      .map((val, idx) => {
        const x = (idx / (data.length - 1)) * 60;
        const y = 20 - ((val - min) / range) * 20;
        return `${x},${y}`;
      })
      .join(" ");

    return (
      <div className="absolute bottom-4 left-8 opacity-20 group-hover:opacity-40 transition-opacity">
        <svg width="60" height="20" className="overflow-visible">
          <polyline
            points={points}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            className="text-primary"
          />
        </svg>
      </div>
    );
  };

  const CardContent = (
    <div
      className={cn(
        "bg-card/95 backdrop-blur-md rounded-2xl border border-border/50 p-8 shadow-lg transition-all duration-500 group relative overflow-hidden",
        "before:absolute before:inset-0 before:bg-gradient-to-br before:from-primary/5 before:to-transparent before:opacity-0 before:transition-opacity before:duration-500",
        clickable &&
          onClick &&
          "cursor-pointer hover:shadow-2xl hover:shadow-primary/10 hover:-translate-y-2 hover:scale-[1.03] hover:border-primary/50 hover:before:opacity-100",
        loading && "animate-pulse",
        className,
      )}
      onClick={onClick}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Gradient overlay */}
      <div className="absolute inset-0 bg-gradient-to-br from-primary/[0.03] via-transparent to-primary/[0.08] opacity-0 group-hover:opacity-100 transition-opacity duration-500" />

      {/* Loading shimmer effect */}
      {loading && (
        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent animate-shimmer" />
      )}

      <div className="relative z-10">
        <div className="flex items-start justify-between">
          <div className="space-y-4 flex-1">
            <div className="flex items-center gap-2">
              <p className="text-sm font-semibold text-muted-foreground/90 uppercase tracking-wider">
                {title}
              </p>
              {isHovered && change !== undefined && (
                <div
                  className={cn(
                    "transition-all duration-300 transform",
                    isPositive
                      ? "text-green-500"
                      : isNegative
                        ? "text-red-500"
                        : "text-muted-foreground",
                  )}
                >
                  {isPositive ? (
                    <TrendingUp className="w-3 h-3" />
                  ) : isNegative ? (
                    <TrendingDown className="w-3 h-3" />
                  ) : null}
                </div>
              )}
            </div>
            {subtitle && (
              <p className="text-xs text-muted-foreground/70">{subtitle}</p>
            )}
            <div className="relative">
              {loading ? (
                <div className="h-9 w-24 bg-muted/50 rounded animate-pulse" />
              ) : (
                <p className="text-3xl font-bold text-foreground group-hover:text-primary transition-all duration-300 group-hover:scale-105">
                  {displayValue}
                </p>
              )}
            </div>
            {change !== undefined && (
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "text-xs font-semibold px-3 py-2 rounded-full shadow-sm transition-all duration-300 transform group-hover:scale-105",
                    isPositive &&
                      "bg-gradient-to-r from-green-100 to-green-50 text-green-700 dark:from-green-900/30 dark:to-green-900/10 dark:text-green-400 border border-green-200/50 dark:border-green-700/30 shadow-green-200/50",
                    isNegative &&
                      "bg-gradient-to-r from-red-100 to-red-50 text-red-700 dark:from-red-900/30 dark:to-red-900/10 dark:text-red-400 border border-red-200/50 dark:border-red-700/30 shadow-red-200/50",
                    change === 0 &&
                      "bg-gradient-to-r from-gray-100 to-gray-50 text-gray-700 dark:from-gray-900/30 dark:to-gray-900/10 dark:text-gray-400 border border-gray-200/50 dark:border-gray-700/30",
                  )}
                >
                  <span className="flex items-center gap-1">
                    {isPositive ? (
                      <TrendingUp className="w-3 h-3" />
                    ) : isNegative ? (
                      <TrendingDown className="w-3 h-3" />
                    ) : null}
                    {isPositive && "+"}
                    {change}%
                  </span>
                </span>
                {changeLabel && (
                  <span className="text-xs text-muted-foreground font-medium group-hover:text-muted-foreground/80 transition-colors">
                    {changeLabel}
                  </span>
                )}
              </div>
            )}
          </div>
          <div className="relative">
            <div className="size-16 rounded-2xl bg-gradient-to-br from-primary/10 to-primary/5 flex items-center justify-center text-primary group-hover:scale-110 group-hover:rotate-3 transition-all duration-500 shadow-inner group-hover:shadow-lg group-hover:shadow-primary/20">
              <div className="transition-all duration-300 group-hover:scale-110">
                {icon}
              </div>
            </div>
            {/* Pulse effect on hover */}
            <div className="absolute inset-0 size-16 rounded-2xl bg-primary/10 animate-ping opacity-0 group-hover:opacity-20 transition-opacity duration-300" />
          </div>
        </div>

        {/* Sparkline */}
        <Sparkline data={resolvedSparklineData} />
      </div>

      {/* Click indicator */}
      {clickable && onClick && (
        <div className="absolute top-6 right-6 opacity-0 group-hover:opacity-100 transition-all duration-300 transform translate-x-2 group-hover:translate-x-0">
          <div className="size-8 rounded-full bg-primary/15 border border-primary/20 flex items-center justify-center backdrop-blur-sm group-hover:bg-primary/25 transition-colors">
            <ChevronRight className="w-4 h-4 text-primary group-hover:translate-x-0.5 transition-transform" />
          </div>
        </div>
      )}

      {/* Bottom accent line */}
      <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-primary/20 via-primary/40 to-primary/20 opacity-0 group-hover:opacity-100 transition-opacity duration-500 rounded-b-2xl" />
    </div>
  );

  return CardContent;
}
