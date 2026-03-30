import React from "react";

export const Spinner: React.FC<{ size?: "sm" | "md" | "lg" }> = ({
  size = "md",
}) => {
  const sizeClass = {
    sm: "w-4 h-4",
    md: "w-6 h-6",
    lg: "w-8 h-8",
  }[size];

  return (
    <div className={`${sizeClass} animate-spin`}>
      <svg className="w-full h-full" viewBox="0 0 24 24" fill="none">
        <circle
          className="opacity-25"
          cx="12"
          cy="12"
          r="10"
          stroke="currentColor"
          strokeWidth="4"
        />
        <path
          className="opacity-75"
          fill="currentColor"
          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
        />
      </svg>
    </div>
  );
};

export const SkeletonLoader: React.FC<{
  width?: string;
  height?: string;
  className?: string;
}> = ({ width = "w-full", height = "h-4", className = "" }) => {
  return (
    <div
      className={`${width} ${height} ${className} bg-gradient-to-r from-muted to-muted-foreground/20 animate-pulse rounded`}
    />
  );
};

export const ProductSkeleton: React.FC = () => {
  return (
    <div className="space-y-4">
      <SkeletonLoader height="h-64" />
      <SkeletonLoader height="h-4" width="w-3/4" />
      <SkeletonLoader height="h-4" width="w-1/2" />
      <SkeletonLoader height="h-8" width="w-full" />
    </div>
  );
};

export const LoadingOverlay: React.FC<{ visible: boolean }> = ({ visible }) => {
  if (!visible) return null;
  return (
    <div className="fixed inset-0 !m-0 bg-black/50 z-[9998] flex items-center justify-center">
      <div className="bg-background rounded-lg p-8 flex flex-col items-center gap-4">
        <Spinner size="lg" />
        <p className="text-foreground font-medium">Loading...</p>
      </div>
    </div>
  );
};
