import { useEffect, useRef, useState, useCallback } from "react";

interface UseIdleTimeoutOptions {
  /**
   * Timeout duration in milliseconds
   */
  timeout: number;
  /**
   * Warning time before timeout in milliseconds
   */
  warningTime: number;
  /**
   * Callback when user becomes idle
   */
  onIdle: () => void;
  /**
   * Callback when warning should be shown
   */
  onWarning: () => void;
  /**
   * Whether the timeout is enabled
   */
  enabled?: boolean;
}

export function useIdleTimeout({
  timeout,
  warningTime,
  onIdle,
  onWarning,
  enabled = true,
}: UseIdleTimeoutOptions) {
  const [isIdle, setIsIdle] = useState(false);
  const [showWarning, setShowWarning] = useState(false);
  const timeoutIdRef = useRef<number | null>(null);
  const warningTimeoutIdRef = useRef<number | null>(null);

  const resetTimer = useCallback(() => {
    // Clear existing timers
    if (timeoutIdRef.current) {
      clearTimeout(timeoutIdRef.current);
    }
    if (warningTimeoutIdRef.current) {
      clearTimeout(warningTimeoutIdRef.current);
    }

    // Reset states
    setIsIdle(false);
    setShowWarning(false);

    if (!enabled) return;

    // Set warning timer
    const warningDelay = timeout - warningTime;
    if (warningDelay > 0) {
      warningTimeoutIdRef.current = window.setTimeout(() => {
        setShowWarning(true);
        onWarning();
      }, warningDelay);
    }

    // Set idle timer
    timeoutIdRef.current = window.setTimeout(() => {
      setIsIdle(true);
      onIdle();
    }, timeout);
  }, [enabled, timeout, warningTime, onIdle, onWarning]);

  useEffect(() => {
    if (!enabled) {
      // Clear timers when disabled
      if (timeoutIdRef.current) {
        clearTimeout(timeoutIdRef.current);
      }
      if (warningTimeoutIdRef.current) {
        clearTimeout(warningTimeoutIdRef.current);
      }
      return;
    }

    // Activity events to track
    const events = [
      "mousedown",
      "mousemove",
      "keypress",
      "scroll",
      "touchstart",
      "click",
    ];

    // Add event listeners
    events.forEach((event) => {
      document.addEventListener(event, resetTimer, true);
    });

    // Start the initial timer
    resetTimer();

    // Cleanup
    return () => {
      events.forEach((event) => {
        document.removeEventListener(event, resetTimer, true);
      });
      if (timeoutIdRef.current) {
        clearTimeout(timeoutIdRef.current);
      }
      if (warningTimeoutIdRef.current) {
        clearTimeout(warningTimeoutIdRef.current);
      }
    };
  }, [enabled, resetTimer]);

  return {
    isIdle,
    showWarning,
    resetTimer,
  };
}
