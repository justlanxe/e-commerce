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

  const clearTimers = useCallback(() => {
    if (timeoutIdRef.current) {
      clearTimeout(timeoutIdRef.current);
      timeoutIdRef.current = null;
    }
    if (warningTimeoutIdRef.current) {
      clearTimeout(warningTimeoutIdRef.current);
      warningTimeoutIdRef.current = null;
    }
  }, []);

  const startTimers = useCallback(() => {
    if (!enabled) return;

    const warningDelay = timeout - warningTime;
    if (warningDelay > 0) {
      warningTimeoutIdRef.current = window.setTimeout(() => {
        setShowWarning(true);
        onWarning();
      }, warningDelay);
    }

    timeoutIdRef.current = window.setTimeout(() => {
      setIsIdle(true);
      onIdle();
    }, timeout);
  }, [enabled, timeout, warningTime, onWarning, onIdle]);

  const resetTimer = useCallback(() => {
    clearTimers();

    // Reset states
    setIsIdle(false);
    setShowWarning(false);

    startTimers();
  }, [clearTimers, startTimers]);

  useEffect(() => {
    if (!enabled) {
      clearTimers();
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
    clearTimers();
    startTimers();

    // Cleanup
    return () => {
      events.forEach((event) => {
        document.removeEventListener(event, resetTimer, true);
      });
      clearTimers();
    };
  }, [enabled, resetTimer, clearTimers, startTimers]);

  return {
    isIdle,
    showWarning,
    resetTimer,
  };
}
