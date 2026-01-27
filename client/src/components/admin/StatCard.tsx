import React from "react";
import { cn } from "../../lib/utils";

interface StatCardProps {
  title: string;
  value: string | number;
  change?: number;
  changeLabel?: string;
  icon: React.ReactNode;
  className?: string;
}

export function StatCard({
  title,
  value,
  change,
  changeLabel,
  icon,
  className,
}: StatCardProps) {
  const isPositive = change && change > 0;
  const isNegative = change && change < 0;

  return (
    <div
      className={cn(
        "bg-card/95 backdrop-blur-md rounded-2xl border border-border/50 p-8 shadow-lg hover:shadow-xl transition-all duration-300 hover:-translate-y-1 hover:scale-105 group",
        className,
      )}
    >
      <div className="flex items-start justify-between">
        <div className="space-y-4 flex-1">
          <p className="text-sm font-semibold text-muted-foreground/90 uppercase tracking-wider">
            {title}
          </p>
          <p className="text-3xl font-bold text-foreground group-hover:text-primary transition-colors">
            {value}
          </p>
          {change !== undefined && (
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  "text-xs font-semibold px-3 py-2 rounded-full shadow-sm",
                  isPositive &&
                    "bg-gradient-to-r from-green-100 to-green-50 text-green-700 dark:from-green-900/30 dark:to-green-900/10 dark:text-green-400 border border-green-200/50 dark:border-green-700/30",
                  isNegative &&
                    "bg-gradient-to-r from-red-100 to-red-50 text-red-700 dark:from-red-900/30 dark:to-red-900/10 dark:text-red-400 border border-red-200/50 dark:border-red-700/30",
                  change === 0 &&
                    "bg-gradient-to-r from-gray-100 to-gray-50 text-gray-700 dark:from-gray-900/30 dark:to-gray-900/10 dark:text-gray-400 border border-gray-200/50 dark:border-gray-700/30",
                )}
              >
                {isPositive && "+"}
                {change}%
              </span>
              {changeLabel && (
                <span className="text-xs text-muted-foreground font-medium">
                  {changeLabel}
                </span>
              )}
            </div>
          )}
        </div>
        <div className="size-16 rounded-2xl bg-gradient-to-br from-primary/10 to-primary/5 flex items-center justify-center text-primary group-hover:scale-110 group-hover:rotate-3 transition-all duration-300 shadow-inner">
          {icon}
        </div>
      </div>
    </div>
  );
}
