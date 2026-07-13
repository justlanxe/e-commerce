import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

// ---------------------------------------------------------------------------
// Shared plumbing for the admin design-tool spotlight tours (Ready-Made
// Template Builder, Product Layout editor). AdminLayout provides the context
// (role gating); each tool hosts its own SpotlightTour via useAdminToolTour
// and offers a "?" replay button wired to openTour.
// ---------------------------------------------------------------------------

export interface AdminTourContextValue {
  /** Whether tours run at all for the current admin (graphic-designer only, for now) */
  enabled: boolean;
}

export const AdminTourContext = createContext<AdminTourContextValue>({
  enabled: false,
});

const SEEN_KEY_PREFIX = "admin_tour_seen:";

function hasSeenTour(toolKey: string): boolean {
  try {
    return Boolean(localStorage.getItem(`${SEEN_KEY_PREFIX}${toolKey}`));
  } catch {
    // If storage is unavailable, treat as seen so the tour never loops on every visit.
    return true;
  }
}

function markTourSeen(toolKey: string) {
  try {
    localStorage.setItem(`${SEEN_KEY_PREFIX}${toolKey}`, "1");
  } catch {
    // Non-fatal: the tour just auto-starts again next visit.
  }
}

/**
 * Per-tool tour state: auto-starts once the first time the tool is opened
 * (after `ready` turns true); `openTour` replays it on demand.
 */
export function useAdminToolTour(toolKey: string, ready: boolean) {
  const { enabled } = useContext(AdminTourContext);
  const [isTourOpen, setIsTourOpen] = useState(false);
  const autoStartedRef = useRef(false);

  useEffect(() => {
    if (!enabled || !ready || autoStartedRef.current) return;
    if (hasSeenTour(toolKey)) return;
    autoStartedRef.current = true;
    const timer = setTimeout(() => setIsTourOpen(true), 800);
    return () => clearTimeout(timer);
  }, [enabled, ready, toolKey]);

  const openTour = useCallback(() => setIsTourOpen(true), []);

  const closeTour = useCallback(() => {
    markTourSeen(toolKey);
    setIsTourOpen(false);
  }, [toolKey]);

  return { enabled, isTourOpen, openTour, closeTour };
}
