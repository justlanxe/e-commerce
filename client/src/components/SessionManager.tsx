import { useState, useCallback } from "react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useIdleTimeout } from "../hooks/useIdleTimeout";
import SessionTimeoutModal from "./SessionTimeoutModal";

const TIMEOUT_DURATION = 30 * 60 * 1000; // 30 minutes in milliseconds
const WARNING_TIME = 2 * 60 * 1000; // 2 minutes warning

export default function SessionManager() {
  const { user, signOut } = useAuth();
  const { addToast } = useToast();
  const [showWarningModal, setShowWarningModal] = useState(false);

  const handleIdle = useCallback(async () => {
    setShowWarningModal(false);
    try {
      await signOut();
      addToast("You have been logged out due to inactivity", "info");
    } catch (error) {
      console.error("Auto logout failed:", error);
    }
  }, [signOut, addToast]);

  const handleWarning = useCallback(() => {
    setShowWarningModal(true);
  }, []);

  // Detect whether this app instance is running inside an iframe (e.g. the
  // admin "Preview" modal that embeds the customer Design Your Own page).
  // Inside the iframe we never want the idle timer to fire, because the
  // user isn't interacting with this window — that would trigger a global
  // signOut and log the admin out of the parent window too.
  const isInsideIframe =
    typeof window !== "undefined" && window.self !== window.top;

  const { resetTimer } = useIdleTimeout({
    timeout: TIMEOUT_DURATION,
    warningTime: WARNING_TIME,
    onIdle: handleIdle,
    onWarning: handleWarning,
    enabled: !!user && !isInsideIframe,
  });

  const handleStayLoggedIn = () => {
    setShowWarningModal(false);
    resetTimer();
    addToast("Session extended", "success");
  };

  const handleLogoutNow = async () => {
    setShowWarningModal(false);
    try {
      await signOut();
      addToast("Logged out successfully", "success");
    } catch {
      addToast("Failed to logout", "error");
    }
  };

  // Don't render anything if user is not logged in
  if (!user) {
    return null;
  }

  return (
    <SessionTimeoutModal
      isOpen={showWarningModal}
      remainingTime={WARNING_TIME}
      onStayLoggedIn={handleStayLoggedIn}
      onLogout={handleLogoutNow}
    />
  );
}
