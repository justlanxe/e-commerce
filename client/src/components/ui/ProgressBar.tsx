import React from "react";

interface ProgressBarProps {
  progress: number;
  className?: string;
  showLabel?: boolean;
  label?: string;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({
  progress,
  className = "",
  showLabel = true,
  label = "Uploading",
}) => {
  const clamped = Math.max(0, Math.min(100, progress));
  return (
    <div className={`space-y-1 ${className}`}>
      <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-primary to-primary/80 transition-all duration-300 rounded-full"
          style={{ width: `${Math.max(clamped, 4)}%` }}
        />
      </div>
      {showLabel && (
        <p className="text-xs text-muted-foreground text-center">
          {label}... {clamped}%
        </p>
      )}
    </div>
  );
};
