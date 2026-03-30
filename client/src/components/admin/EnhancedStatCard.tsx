import React from "react";
import { StatCard } from "./StatCard";

interface EnhancedStatCardProps {
  title: string;
  value: string | number;
  change?: number;
  changeLabel?: string;
  icon: React.ReactNode;
  onClick?: () => void;
  colorTheme?: "primary" | "success" | "danger" | "info";
}

export function EnhancedStatCard({
  title,
  value,
  change,
  changeLabel,
  icon,
  onClick,
  colorTheme = "primary",
}: EnhancedStatCardProps) {
  const generateSparklineData = (baseValue: number) => {
    const variation = baseValue * 0.3;
    const points: number[] = [];
    const seed = Array.from(title).reduce(
      (acc, char) => acc + char.charCodeAt(0),
      0,
    );

    for (let i = 0; i < 7; i++) {
      const deterministicOffset = Math.sin((seed + i + 1) * 1.618) * 0.5;
      points.push(Math.max(0, baseValue + deterministicOffset * variation));
    }

    points[6] = typeof value === "number" ? value : baseValue;
    return points;
  };

  const getSubtitle = (title: string) => {
    const subtitles: Record<string, string> = {
      "Total Products": "Active inventory items",
      "Total Sales": "Completed orders",
      Revenue: "Total earnings",
      "Active Users": "Registered customers",
    };
    return subtitles[title] || "";
  };

  const baseValue =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.includes("$")
        ? parseInt(value.replace(/[$,]/g, ""))
        : 100;

  return (
    <StatCard
      title={title}
      value={value}
      change={change}
      changeLabel={changeLabel}
      subtitle={getSubtitle(title)}
      sparklineData={generateSparklineData(baseValue)}
      icon={icon}
      onClick={onClick}
      className={`enhanced-stat-card-${colorTheme}`}
    />
  );
}
