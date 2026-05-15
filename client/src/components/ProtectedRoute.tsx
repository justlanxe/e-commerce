import React, { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { Spinner } from "./ui/Loading";
import { apiService } from "../services/api";
import { isValidPhilippineE164Phone, toPhilippineE164Phone } from "../lib/phoneValidation";

interface ProtectedRouteProps {
  children: React.ReactNode;
  redirectTo?: string;
}

/**
 * ProtectedRoute component that wraps routes requiring authentication.
 * Redirects unauthenticated users to the login page.
 */
const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  redirectTo = "/login",
}) => {
  const { user, loading } = useAuth();
  const location = useLocation();
  const [checkingPhoneCompletion, setCheckingPhoneCompletion] = useState(false);
  const [isPhoneComplete, setIsPhoneComplete] = useState(true);

  useEffect(() => {
    let isMounted = true;

    const checkPhoneCompletion = async () => {
      if (!user || user.isAdmin) {
        if (isMounted) {
          setIsPhoneComplete(true);
          setCheckingPhoneCompletion(false);
        }
        return;
      }

      setCheckingPhoneCompletion(true);
      try {
        const profile = (await apiService.getUserProfile()) as {
          phone_number?: string;
        };
        const phone = toPhilippineE164Phone(profile?.phone_number || "");
        if (isMounted) {
          setIsPhoneComplete(Boolean(phone) && isValidPhilippineE164Phone(phone));
        }
      } catch {
        // Fail open on transient profile fetch issues to avoid locking out users unexpectedly.
        if (isMounted) {
          setIsPhoneComplete(true);
        }
      } finally {
        if (isMounted) {
          setCheckingPhoneCompletion(false);
        }
      }
    };

    void checkPhoneCompletion();

    return () => {
      isMounted = false;
    };
  }, [user]);

  // Show loading spinner while checking auth state
  if (loading || checkingPhoneCompletion) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <Spinner size="lg" />
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  // Redirect to login if not authenticated
  if (!user) {
    // Save the attempted URL for redirecting after login
    return <Navigate to={redirectTo} state={{ from: location }} replace />;
  }

  if (!user.isAdmin && !isPhoneComplete) {
    return (
      <Navigate
        to="/login"
        state={{ from: location, requirePhoneCompletion: true }}
        replace
      />
    );
  }

  // Render the protected content
  return <>{children}</>;
};

/**
 * AdminProtectedRoute component that wraps admin routes.
 * Redirects non-admin or unauthenticated users to the admin login page.
 */
export const AdminProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  redirectTo = "/admin/login",
}) => {
  const { user, loading, mustChangePassword } = useAuth();
  const location = useLocation();

  // Show loading spinner while checking auth state
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <Spinner size="lg" />
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  // Redirect to admin login if not authenticated or not an admin
  if (!user || !user.isAdmin) {
    // Save the attempted URL for redirecting after login
    return <Navigate to={redirectTo} state={{ from: location }} replace />;
  }

  // Force password change for admin-created staff accounts
  if (mustChangePassword && location.pathname !== "/change-password") {
    return <Navigate to="/change-password" state={{ from: location }} replace />;
  }

  // Render the protected admin content
  return <>{children}</>;
};

export default ProtectedRoute;
