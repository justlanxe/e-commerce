import React, { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { Shield, X } from "lucide-react";
import { usePageTitle } from "../../hooks/usePageTitle";
import { useToast } from "../../context/ToastContext";
import { useAuth } from "../../context/AuthContext";
import { apiService } from "../../services/api";
import { Spinner } from "../../components/ui/Loading";
import boatLogo from "../../assets/KST LOGO.png";

const AdminLogin: React.FC = () => {
  usePageTitle("Staff Portal — Login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});

  // Staff reset modal state
  const [staffResetOpen, setStaffResetOpen] = useState(false);
  const [staffResetEmail, setStaffResetEmail] = useState("");
  const [staffResetReason, setStaffResetReason] = useState("");
  const [staffResetLoading, setStaffResetLoading] = useState(false);
  const [staffResetMessage, setStaffResetMessage] = useState("");

  const { addToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const {
    user,
    signInWithEmail,
    signInWithGoogle,
    setAuthPersistence,
    error: authError,
    clearError,
  } = useAuth();

  // Redirect if already logged in
  useEffect(() => {
    if (user?.isAdmin) {
      addToast("Login successful!", "success");
      const from =
        (location.state as { from?: { pathname: string } })?.from?.pathname ||
        "/admin";
      navigate(from, { replace: true });
    } else if (user && user.adminStatusResolved) {
      addToast("Signed in! You don't have staff access.", "info");
      navigate("/", { replace: true });
    }
    // If adminStatusResolved is still false, wait for the next auth update
    // instead of misrouting a staff account to the customer landing page.
  }, [user, navigate, location, addToast]);

  // Show auth errors as toasts
  useEffect(() => {
    if (authError) {
      addToast(authError, "error");
      clearError();
    }
  }, [authError, addToast, clearError]);

  const validate = () => {
    const newErrors: { email?: string; password?: string } = {};

    if (!email) {
      newErrors.email = "Email is required";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      newErrors.email = "Please enter a valid email address";
    }

    if (!password) {
      newErrors.password = "Password is required";
    } else if (password.length < 6) {
      newErrors.password = "Password must be at least 6 characters";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setIsLoading(true);
    try {
      await setAuthPersistence(rememberMe);
      await signInWithEmail(email, password);
    } catch {
      // Error is handled by auth context
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-50 via-white to-slate-100 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 px-4">
      <div className="w-full max-w-md">
        {/* Logo and branding */}
        <div className="mb-8 flex flex-col items-center animate-slideInUp">
          <img
            src={boatLogo}
            alt="KST Logo"
            className="mb-4 h-16 w-auto object-contain"
          />
          <div className="flex items-center gap-2.5 text-foreground">
            <Shield className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-bold tracking-tight">Staff Portal</h1>
          </div>
          <p className="mt-2 text-center text-sm text-muted-foreground">
            Sign in with your company credentials
          </p>
        </div>

        {/* Main login card */}
        <div className="rounded-2xl bg-card border border-border p-8 shadow-lg animate-scaleIn">
          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            {/* Email Input */}
            <div className="flex flex-col gap-2">
              <label
                className="text-sm font-medium ml-1 text-foreground"
                htmlFor="admin-email"
              >
                Email Address
              </label>
              <input
                id="admin-email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errors.email) setErrors({ ...errors, email: undefined });
                }}
                className={`w-full h-12 px-4 rounded-xl border ${
                  errors.email
                    ? "border-red-500 focus:ring-red-500"
                    : "border-border focus:ring-primary"
                } bg-background text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 transition-all duration-300 hover:border-gray-300 dark:hover:border-gray-700`}
                placeholder="your.name@kstmerchandising.net"
                disabled={isLoading}
                autoComplete="email"
              />
              {errors.email && (
                <p className="text-xs text-red-500 ml-1">{errors.email}</p>
              )}
            </div>

            {/* Password Input */}
            <div className="flex flex-col gap-2">
              <label
                className="text-sm font-medium ml-1 text-foreground"
                htmlFor="admin-password"
              >
                Password
              </label>
              <input
                id="admin-password"
                type="password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errors.password)
                    setErrors({ ...errors, password: undefined });
                }}
                className={`w-full h-12 px-4 rounded-xl border ${
                  errors.password
                    ? "border-red-500 focus:ring-red-500"
                    : "border-border focus:ring-primary"
                } bg-background text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 transition-all duration-300 hover:border-gray-300 dark:hover:border-gray-700`}
                placeholder="Enter your password"
                disabled={isLoading}
                autoComplete="current-password"
              />
              {errors.password && (
                <p className="text-xs text-red-500 ml-1">{errors.password}</p>
              )}
            </div>

            {/* Remember Me & Forgot Password */}
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 cursor-pointer text-foreground hover:text-primary transition-colors duration-300">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded border-border transition-colors duration-200 cursor-pointer"
                />
                <span className="text-sm">Remember me</span>
              </label>
              <button
                type="button"
                onClick={() => {
                  setStaffResetOpen(true);
                  setStaffResetMessage("");
                }}
                className="text-sm text-primary hover:underline transition-all duration-300"
              >
                Forgot password?
              </button>
            </div>

            {/* Login Button */}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full h-12 rounded-full bg-primary text-primary-foreground text-base font-bold hover:brightness-95 hover:scale-[1.02] transition-all duration-300 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:brightness-100 disabled:hover:scale-100 flex items-center justify-center gap-2"
            >
              {isLoading ? (
                <>
                  <Spinner size="sm" />
                  Signing in...
                </>
              ) : (
                <>
                  <Shield className="w-4 h-4" />
                  Sign In
                </>
              )}
            </button>
          </form>

          {/* Divider */}
          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-border"></div>
            </div>
            <div className="relative flex justify-center text-sm">
              <span className="px-4 bg-card text-muted-foreground">Or</span>
            </div>
          </div>

          {/* Google Sign In */}
          <button
            type="button"
            onClick={async () => {
              setIsGoogleLoading(true);
              try {
                await setAuthPersistence(rememberMe);
                await signInWithGoogle();
              } catch {
                // Error handled by auth context
              } finally {
                setIsGoogleLoading(false);
              }
            }}
            disabled={isGoogleLoading || isLoading}
            className="w-full h-12 flex items-center justify-center gap-3 rounded-xl border border-border bg-background text-foreground hover:border-primary/50 hover:bg-muted transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isGoogleLoading ? (
              <Spinner size="sm" />
            ) : (
              <>
                <svg className="size-5" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                </svg>
                <span className="text-sm font-medium">Sign in with Google</span>
              </>
            )}
          </button>

          {/* Security notice */}
          <div className="mt-6 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
            <p className="text-xs text-amber-700 dark:text-amber-300 text-center">
              <Shield className="inline h-3.5 w-3.5 mr-1 -mt-0.5" />
              Authorized personnel only. All access is logged.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="mt-6 text-center">
          <p className="text-xs text-muted-foreground">
            &copy; 2026 KST Merchandising. All rights reserved.
          </p>
        </div>
      </div>

      {/* Staff Password Reset Request Modal */}
      {staffResetOpen && (
        <div className="fixed inset-0 !m-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-card rounded-2xl shadow-xl max-w-md w-full mx-4 border border-border animate-scaleIn">
            <div className="flex items-center justify-between p-6 border-b border-border">
              <h2 className="text-xl font-semibold text-foreground">
                Request Password Reset
              </h2>
              <button
                onClick={() => {
                  setStaffResetOpen(false);
                  setStaffResetMessage("");
                  setStaffResetEmail("");
                  setStaffResetReason("");
                }}
                className="text-muted-foreground hover:text-foreground transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-6">
              <p className="text-sm text-muted-foreground mb-4">
                Enter your staff email below. An admin will reset your
                password to the default and you'll be notified.
              </p>

              {staffResetMessage && (
                <div className="mb-4 p-2.5 rounded-lg bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-800 text-sm text-green-700 dark:text-green-300">
                  {staffResetMessage}
                </div>
              )}

              <div className="mb-4">
                <label
                  htmlFor="staff-reset-email"
                  className="block text-sm font-medium text-foreground mb-2"
                >
                  Email Address
                </label>
                <input
                  id="staff-reset-email"
                  type="email"
                  value={staffResetEmail}
                  onChange={(e) => setStaffResetEmail(e.target.value)}
                  className="w-full h-12 px-4 rounded-xl border border-border bg-background text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 focus:ring-primary transition-all"
                  placeholder="your.name@kstmerchandising.net"
                  disabled={staffResetLoading}
                />
              </div>

              <div className="mb-4">
                <label
                  htmlFor="staff-reset-reason"
                  className="block text-sm font-medium text-foreground mb-2"
                >
                  Reason <span className="text-muted-foreground font-normal">(optional)</span>
                </label>
                <textarea
                  id="staff-reset-reason"
                  value={staffResetReason}
                  onChange={(e) => setStaffResetReason(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-border bg-background text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 focus:ring-primary transition-all resize-none h-16"
                  placeholder="Why do you need a reset?"
                  disabled={staffResetLoading}
                />
              </div>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setStaffResetOpen(false);
                    setStaffResetMessage("");
                    setStaffResetEmail("");
                    setStaffResetReason("");
                  }}
                  className="flex-1 h-11 rounded-full border border-border text-foreground hover:bg-muted transition-colors font-medium"
                  disabled={staffResetLoading}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={staffResetLoading || !staffResetEmail.trim()}
                  onClick={async () => {
                    setStaffResetLoading(true);
                    setStaffResetMessage("");
                    try {
                      const res = await apiService.staffRequestPasswordReset(
                        staffResetEmail.trim(),
                        staffResetReason.trim() || undefined,
                      );
                      setStaffResetMessage(res.message);
                      setStaffResetEmail("");
                      setStaffResetReason("");
                    } catch {
                      setStaffResetMessage(
                        "Something went wrong. Please try again.",
                      );
                    } finally {
                      setStaffResetLoading(false);
                    }
                  }}
                  className="flex-1 h-11 rounded-full bg-primary text-primary-foreground hover:brightness-95 transition-all font-medium disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {staffResetLoading ? "Submitting..." : "Submit Request"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminLogin;
