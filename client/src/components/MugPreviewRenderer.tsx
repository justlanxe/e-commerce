import React, { useEffect, useState, useRef, useCallback } from "react";
import { warpDesignForMug, type WarpAngle } from "../lib/warpUtils";

interface MugPreviewRendererProps {
  /** Base64 data URL of the flat canvas design */
  canvasPreviewUrl: string;
  /** Current viewing angle */
  angle: WarpAngle;
  /** Output dimensions */
  width?: number;
  height?: number;
  /** Additional CSS classes */
  className?: string;
  /** Debounce delay in ms for re-rendering */
  debounceMs?: number;
}

/**
 * Renders a warped preview of the user's design on a mug
 * Applies cylindrical distortion to simulate wrap-around effect
 */
const MugPreviewRenderer: React.FC<MugPreviewRendererProps> = ({
  canvasPreviewUrl,
  angle,
  width = 260,
  height = 210,
  className = "",
  debounceMs = 100,
}) => {
  const [warpedUrl, setWarpedUrl] = useState<string>("");
  const [isLoading, setIsLoading] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const generateWarpedPreview = useCallback(async () => {
    if (!canvasPreviewUrl) {
      setWarpedUrl("");
      return;
    }

    setIsLoading(true);
    try {
      const warped = await warpDesignForMug(
        canvasPreviewUrl,
        angle,
        width,
        height
      );
      setWarpedUrl(warped);
    } catch (err) {
      console.error("Warp failed:", err);
      // Fallback to flat preview on error
      setWarpedUrl(canvasPreviewUrl);
    } finally {
      setIsLoading(false);
    }
  }, [canvasPreviewUrl, angle, width, height]);

  useEffect(() => {
    // Debounce warp generation to avoid excessive re-renders
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    debounceRef.current = setTimeout(() => {
      generateWarpedPreview();
    }, debounceMs);

    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, [generateWarpedPreview, debounceMs]);

  if (!warpedUrl && !isLoading) {
    return (
      <div
        className={`flex items-center justify-center bg-gray-100 dark:bg-gray-800 rounded ${className}`}
        style={{ width, height }}
      >
        <span className="text-sm text-gray-400">No design</span>
      </div>
    );
  }

  return (
    <div className={`relative ${className}`} style={{ width, height }}>
      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-white/50 dark:bg-black/30 rounded z-10">
          <div className="w-5 h-5 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
        </div>
      )}
      {warpedUrl && (
        <img
          src={warpedUrl}
          alt={`Mug preview - ${angle} view`}
          className="w-full h-full object-contain"
          style={{ opacity: isLoading ? 0.5 : 1 }}
        />
      )}
    </div>
  );
};

export default MugPreviewRenderer;
