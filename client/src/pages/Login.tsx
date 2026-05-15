import React, { useState, useEffect } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft, Phone, Mail, Shield, X } from "lucide-react";
import { usePageTitle } from "../hooks/usePageTitle";
import { useToast } from "../context/ToastContext";
import { useAuth } from "../context/AuthContext";
import { apiService } from "../services/api";
import { Spinner } from "../components/ui/Loading";
import ForgotPasswordModal from "../components/ForgotPasswordModal";
import boatLogo from "../assets/KST LOGO.png";
import {
  formatPhilippinePhoneDisplay,
  isValidPhilippineE164Phone,
  PHONE_PH_DISPLAY_MAX_LENGTH,
  PHONE_PH_ERROR,
  toPhilippineE164Phone,
} from "../lib/phoneValidation";

type AuthMethod = "email" | "phone" | "admin";

interface AuthNavigationState {
  from?: {
    pathname?: string;
  };
  email?: string;
  verificationRequired?: boolean;
  requirePhoneCompletion?: boolean;
}

const Login: React.FC = () => {
  usePageTitle("Login");
  const [authMethod, setAuthMethod] = useState<AuthMethod>("email");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [verificationCode, setVerificationCode] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [forgotPasswordOpen, setForgotPasswordOpen] = useState(false);
  const [staffResetOpen, setStaffResetOpen] = useState(false);
  const [staffResetEmail, setStaffResetEmail] = useState("");
  const [staffResetReason, setStaffResetReason] = useState("");
  const [staffResetLoading, setStaffResetLoading] = useState(false);
  const [staffResetMessage, setStaffResetMessage] = useState("");
  const [showPhoneCompletionModal, setShowPhoneCompletionModal] = useState(false);
  const [googlePhoneNumber, setGooglePhoneNumber] = useState("");
  const [googlePhoneError, setGooglePhoneError] = useState("");
  const [isSavingGooglePhone, setIsSavingGooglePhone] = useState(false);
  const [blockAutoRedirect, setBlockAutoRedirect] = useState(false);
  const [errors, setErrors] = useState<{
    email?: string;
    password?: string;
    phone?: string;
    code?: string;
  }>({});
  const [isLoading, setIsLoading] = useState(false);

  const { addToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const {
    user,
    signInWithEmail,
    signInWithGoogle,
    signInWithFacebook,
    sendPhoneVerification,
    verifyPhoneCode,
    setAuthPersistence,
    signOut,
    resetPassword,
    isPhoneVerificationSent,
    phoneVerificationLoading,
    error: authError,
    clearError,
  } = useAuth();

  const navigationState = location.state as AuthNavigationState | undefined;

  // Redirect if already logged in
  useEffect(() => {
    if (user && !blockAutoRedirect && !navigationState?.requirePhoneCompletion) {
      // Admin logins always go to /admin panel; other logins return to their original page
      if (authMethod === "admin" || user.isAdmin) {
        navigate("/admin", { replace: true });
        return;
      }
      const from = navigationState?.from?.pathname || "/";
      navigate(from, { replace: true });
    }
  }, [
    user,
    navigate,
    authMethod,
    blockAutoRedirect,
    navigationState?.from?.pathname,
    navigationState?.requirePhoneCompletion,
  ]);

  useEffect(() => {
    let isMounted = true;

    const enforcePhoneCompletion = async () => {
      if (!user || !navigationState?.requirePhoneCompletion) {
        return;
      }

      // Admin / manager / superadmin users skip phone completion — go straight to admin panel
      if (user.isAdmin) {
        setBlockAutoRedirect(false);
        navigate("/admin", { replace: true });
        return;
      }

      setBlockAutoRedirect(true);

      try {
        const profile = (await apiService.getUserProfile()) as {
          phone_number?: string;
        };
        const phone = toPhilippineE164Phone(profile?.phone_number || "");

        if (!isMounted) {
          return;
        }

        if (phone && isValidPhilippineE164Phone(phone)) {
          const defaultPath = user.isAdmin ? "/admin" : "/";
          const from = navigationState?.from?.pathname || defaultPath;
          setBlockAutoRedirect(false);
          navigate(from, { replace: true });
          return;
        }

        setGooglePhoneNumber(phone);
        setGooglePhoneError("");
        setShowPhoneCompletionModal(true);
      } catch {
        if (!isMounted) {
          return;
        }
        setGooglePhoneNumber("");
        setGooglePhoneError("");
        setShowPhoneCompletionModal(true);
      }
    };

    void enforcePhoneCompletion();

    return () => {
      isMounted = false;
    };
  }, [
    user,
    navigationState?.requirePhoneCompletion,
    navigationState?.from?.pathname,
    navigate,
  ]);

  useEffect(() => {
    const state = navigationState;

    if (state?.email) {
      setEmail(state.email);
    }
  }, [navigationState]);

  // Show auth errors as toasts
  useEffect(() => {
    if (authError) {
      addToast(authError, "error");
      clearError();
    }
  }, [authError, addToast, clearError]);

  const validateEmailForm = () => {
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

  const validatePhoneForm = () => {
    const newErrors: { phone?: string } = {};
    const normalizedPhone = toPhilippineE164Phone(phoneNumber);

    if (!normalizedPhone) {
      newErrors.phone = "Phone number is required";
    } else if (!isValidPhilippineE164Phone(normalizedPhone)) {
      newErrors.phone = PHONE_PH_ERROR;
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const validateVerificationCode = () => {
    const newErrors: { code?: string } = {};

    if (!verificationCode) {
      newErrors.code = "Verification code is required";
    } else if (!/^\d{6}$/.test(verificationCode)) {
      newErrors.code = "Please enter a 6-digit code";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateEmailForm()) {
      addToast("Please fix the errors below", "error");
      return;
    }

    setIsLoading(true);
    try {
      await setAuthPersistence(rememberMe);
      await signInWithEmail(email, password);
      addToast("Login successful!", "success");
    } catch {
      // Error is handled by auth context
    } finally {
      setIsLoading(false);
    }
  };

  const handlePhoneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validatePhoneForm()) {
      addToast("Please fix the errors below", "error");
      return;
    }

    try {
      await setAuthPersistence(rememberMe);
      await sendPhoneVerification(toPhilippineE164Phone(phoneNumber));
      addToast("Verification code sent!", "success");
    } catch {
      // Error is handled by auth context
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateVerificationCode()) {
      addToast("Please fix the errors below", "error");
      return;
    }

    setIsLoading(true);
    try {
      await verifyPhoneCode(verificationCode);
      addToast("Login successful!", "success");
    } catch {
      // Error is handled by auth context
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    try {
      setBlockAutoRedirect(true);
      await setAuthPersistence(rememberMe);
      await signInWithGoogle();

      const profile = (await apiService.getUserProfile()) as {
        phone_number?: string;
      };
      const phone = toPhilippineE164Phone(profile?.phone_number || "");
      if (!phone || !isValidPhilippineE164Phone(phone)) {
        setGooglePhoneNumber(phone);
        setGooglePhoneError("");
        setShowPhoneCompletionModal(true);
        addToast("Please complete your phone number to continue.", "info");
        return;
      }

      setBlockAutoRedirect(false);
      addToast("Login successful!", "success");
    } catch {
      setBlockAutoRedirect(false);
      // Error is handled by auth context
    }
  };

  const handleCancelGooglePhoneCompletion = async () => {
    setIsSavingGooglePhone(true);
    try {
      await signOut();
      setShowPhoneCompletionModal(false);
      setGooglePhoneNumber("");
      setGooglePhoneError("");
      setBlockAutoRedirect(false);
      addToast("Google sign-in cancelled. Phone number is required.", "info");
      navigate("/login", { replace: true });
    } catch {
      addToast("Failed to cancel session. Please refresh.", "error");
    } finally {
      setIsSavingGooglePhone(false);
    }
  };

  const handleCompleteGooglePhone = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = toPhilippineE164Phone(googlePhoneNumber);

    if (!normalized) {
      setGooglePhoneError("Phone number is required.");
      return;
    }

    if (!isValidPhilippineE164Phone(normalized)) {
      setGooglePhoneError(PHONE_PH_ERROR);
      return;
    }

    setGooglePhoneError("");
    setIsSavingGooglePhone(true);
    try {
      await apiService.updateUserProfile({ phone_number: normalized });
      setShowPhoneCompletionModal(false);
      setBlockAutoRedirect(false);
      addToast("Phone number saved.", "success");

      const defaultPath = authMethod === "admin" ? "/dashboard" : "/";
      const from =
        navigationState?.from?.pathname || defaultPath;
      navigate(from, { replace: true });
    } catch {
      addToast("Failed to save phone number.", "error");
    } finally {
      setIsSavingGooglePhone(false);
    }
  };

  const handleFacebookSignIn = async () => {
    try {
      await setAuthPersistence(rememberMe);
      await signInWithFacebook();
      addToast("Login successful!", "success");
    } catch {
      // Error is handled by auth context
    }
  };

  const handleForgotPassword = async (email: string) => {
    try {
      await resetPassword(email);
      addToast("Password reset email sent! Check your inbox.", "success");
    } catch (error) {
      addToast("Failed to send reset email. Please try again.", "error");
      throw error;
    }
  };

  return (
    <div className="flex min-h-screen w-full flex-row overflow-hidden">
      {/* Left Section: Form */}
      <div className="flex w-full flex-col justify-center px-6 py-12 lg:w-[45%] lg:px-20 xl:px-32 bg-background relative animate-fadeIn">
        {/* Logo Header */}
        <div className="absolute top-8 left-8 lg:left-20 xl:left-32 flex items-center gap-3 animate-slideInLeft">
          <img
            src={boatLogo}
            alt="KST Merchandising logo"
            className="h-10 w-10 hover:scale-110 transition-transform duration-300"
          />
          <Link
            to="/"
            className="text-xl font-bold tracking-tight text-foreground hover:text-primary transition-colors duration-300"
          >
            KST Merchandising
          </Link>
        </div>

        {/* Back Button */}
        <Link
          to="/"
          className="absolute top-8 right-8 lg:right-20 xl:right-32 inline-flex items-center justify-center size-10 rounded-full bg-card border border-border text-muted-foreground hover:text-foreground hover:bg-primary/10 hover:border-primary transition-all duration-300 animate-slideInRight group"
          aria-label="Go back to home"
          title="Back to home"
        >
          <ArrowLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform duration-300" />
        </Link>

        <div className="flex flex-col max-w-[480px] w-full mx-auto mt-12 lg:mt-0">
          {/* Text Content */}
          {!showPhoneCompletionModal && (
            <div className="mb-10 animate-slideInUp">
              <h1 className="text-4xl font-bold tracking-tight mb-3 text-foreground">
                Welcome Back
              </h1>
              <p className="text-muted-foreground text-base leading-relaxed">
                Log in to access your account and saved designs.
              </p>
            </div>
          )}


          {showPhoneCompletionModal && (
            <div className="mb-8 animate-scaleIn">
              <div className="mb-5">
                <h2 className="text-3xl font-bold tracking-tight text-foreground">
                  One Last Step
                </h2>
                <p className="text-muted-foreground text-base leading-relaxed mt-2">
                  Add your primary phone number to finish Google sign-in.
                </p>
              </div>

              <form onSubmit={handleCompleteGooglePhone} className="flex flex-col gap-5">
                <div className="flex flex-col gap-2">
                  <label
                    className="text-sm font-medium ml-2 text-foreground"
                    htmlFor="google-complete-phone"
                  >
                    Primary Phone Number *
                  </label>
                  <input
                    id="google-complete-phone"
                    type="tel"
                    value={formatPhilippinePhoneDisplay(googlePhoneNumber)}
                    onChange={(e) => {
                      setGooglePhoneNumber(toPhilippineE164Phone(e.target.value));
                      if (googlePhoneError) setGooglePhoneError("");
                    }}
                    inputMode="tel"
                    maxLength={PHONE_PH_DISPLAY_MAX_LENGTH}
                    className={`w-full h-12 px-4 rounded-xl border ${
                      googlePhoneError
                        ? "border-red-500 focus:ring-red-500"
                        : "border-border focus:ring-primary"
                    } bg-card text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 transition-all duration-300 hover:border-gray-300 dark:hover:border-gray-700`}
                    placeholder="+639171234567"
                    disabled={isSavingGooglePhone}
                  />
                  {googlePhoneError && (
                    <p className="text-xs text-red-500 ml-2">{googlePhoneError}</p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      void handleCancelGooglePhoneCompletion();
                    }}
                    disabled={isSavingGooglePhone}
                    className="h-12 rounded-full border border-border bg-card text-foreground text-sm font-semibold hover:border-primary hover:scale-105 transition-all duration-300 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingGooglePhone}
                    className="h-12 rounded-full bg-primary text-primary-foreground text-base font-bold hover:brightness-95 hover:scale-105 transition-all duration-300 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:brightness-100 disabled:hover:scale-100 flex items-center justify-center gap-2"
                  >
                    {isSavingGooglePhone ? (
                      <>
                        <Spinner size="sm" />
                        Saving...
                      </>
                    ) : (
                      "Save and Continue"
                    )}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Auth Method Tabs */}
          {!showPhoneCompletionModal && <div className="flex gap-2 mb-6 animate-scaleIn">
            <button
              type="button"
              onClick={() => setAuthMethod("email")}
              className={`flex-1 flex items-center justify-center gap-2 h-12 rounded-xl border transition-all duration-300 ${
                authMethod === "email"
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-card text-foreground border-border hover:border-primary"
              }`}
            >
              <Mail className="w-4 h-4" />
              <span className="text-sm font-medium">Email</span>
            </button>
            <button
              type="button"
              onClick={() => setAuthMethod("phone")}
              className={`flex-1 flex items-center justify-center gap-2 h-12 rounded-xl border transition-all duration-300 ${
                authMethod === "phone"
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-card text-foreground border-border hover:border-primary"
              }`}
            >
              <Phone className="w-4 h-4" />
              <span className="text-sm font-medium">Phone</span>
            </button>
            <button
              type="button"
              onClick={() => setAuthMethod("admin")}
              className={`flex-1 flex items-center justify-center gap-2 h-12 rounded-xl border transition-all duration-300 ${
                authMethod === "admin"
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-card text-foreground border-border hover:border-primary"
              }`}
            >
              <Shield className="w-4 h-4" />
              <span className="text-sm font-medium">Admin</span>
            </button>
          </div>}

          {/* Invisible reCAPTCHA container */}
          <div id="recaptcha-container"></div>

          {/* Admin Login Alert */}
          {!showPhoneCompletionModal && authMethod === "admin" && (
            <div className="mb-4 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 animate-scaleIn">
              <div className="flex items-start gap-3">
                <Shield className="w-5 h-5 text-amber-600 dark:text-amber-500 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-amber-900 dark:text-amber-100">
                    Admin Access
                  </p>
                  <p className="text-xs text-amber-700 dark:text-amber-300 mt-1">
                    This is a secure admin login. Only authorized personnel
                    should access this area.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Email Login Form */}
          {!showPhoneCompletionModal && authMethod === "email" && (
            <form
              onSubmit={handleEmailSubmit}
              className="flex flex-col gap-5 animate-scaleIn"
            >
              {/* Email Input */}
              <div className="flex flex-col gap-2">
                <label
                  className="text-sm font-medium ml-2 text-foreground"
                  htmlFor="email"
                >
                  Email Address
                </label>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errors.email)
                      setErrors({ ...errors, email: undefined });
                  }}
                  className={`w-full h-12 px-4 rounded-xl border ${
                    errors.email
                      ? "border-red-500 focus:ring-red-500"
                      : "border-border focus:ring-primary"
                  } bg-card text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 transition-all duration-300 hover:border-gray-300 dark:hover:border-gray-700`}
                  placeholder="you@example.com"
                  disabled={isLoading}
                />
                {errors.email && (
                  <p className="text-xs text-red-500 ml-2">{errors.email}</p>
                )}
              </div>

              {/* Password Input */}
              <div className="flex flex-col gap-2">
                <label
                  className="text-sm font-medium ml-2 text-foreground"
                  htmlFor="password"
                >
                  Password
                </label>
                <input
                  id="password"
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
                  } bg-card text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 transition-all duration-300 hover:border-gray-300 dark:hover:border-gray-700`}
                  placeholder="Enter your password"
                  disabled={isLoading}
                />
                {errors.password && (
                  <p className="text-xs text-red-500 ml-2">{errors.password}</p>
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
                  onClick={() => setForgotPasswordOpen(true)}
                  className="text-sm text-primary hover:underline transition-all duration-300"
                >
                  Forgot password?
                </button>
              </div>

              {/* Login Button */}
              <button
                type="submit"
                disabled={isLoading}
                className="w-full h-12 rounded-full bg-primary text-primary-foreground text-base font-bold hover:brightness-95 hover:scale-105 transition-all duration-300 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:brightness-100 disabled:hover:scale-100 flex items-center justify-center gap-2"
              >
                {isLoading ? (
                  <>
                    <Spinner size="sm" />
                    Logging in...
                  </>
                ) : (
                  "Log In"
                )}
              </button>
            </form>
          )}

          {/* Admin Login Form */}
          {!showPhoneCompletionModal && authMethod === "admin" && (
            <form
              onSubmit={handleEmailSubmit}
              className="flex flex-col gap-5 animate-scaleIn"
            >
              {/* Email Input */}
              <div className="flex flex-col gap-2">
                <label
                  className="text-sm font-medium ml-2 text-foreground"
                  htmlFor="admin-email"
                >
                  Admin Email
                </label>
                <input
                  id="admin-email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errors.email)
                      setErrors({ ...errors, email: undefined });
                  }}
                  className={`w-full h-12 px-4 rounded-xl border ${
                    errors.email
                      ? "border-red-500 focus:ring-red-500"
                      : "border-border focus:ring-primary"
                  } bg-card text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 transition-all duration-300 hover:border-gray-300 dark:hover:border-gray-700`}
                  placeholder="your.name@kstmerchandising.net"
                  disabled={isLoading}
                />
                {errors.email && (
                  <p className="text-xs text-red-500 ml-2">{errors.email}</p>
                )}
              </div>

              {/* Password Input */}
              <div className="flex flex-col gap-2">
                <label
                  className="text-sm font-medium ml-2 text-foreground"
                  htmlFor="admin-password"
                >
                  Admin Password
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
                  } bg-card text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 transition-all duration-300 hover:border-gray-300 dark:hover:border-gray-700`}
                  placeholder="Enter admin password"
                  disabled={isLoading}
                />
                {errors.password && (
                  <p className="text-xs text-red-500 ml-2">{errors.password}</p>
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
                className="w-full h-12 rounded-full bg-primary text-primary-foreground text-base font-bold hover:brightness-95 hover:scale-105 transition-all duration-300 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:brightness-100 disabled:hover:scale-100 flex items-center justify-center gap-2"
              >
                {isLoading ? (
                  <>
                    <Spinner size="sm" />
                    Logging in...
                  </>
                ) : (
                  <>
                    <Shield className="w-4 h-4" />
                    Admin Login
                  </>
                )}
              </button>

            </form>
          )}

          {/* Staff Password Reset Request Modal */}
          {staffResetOpen && (
            <div className="fixed inset-0 !m-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
              <div className="bg-background rounded-lg shadow-xl max-w-md w-full mx-4">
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
                    className="text-muted-foreground hover:text-foreground"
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
                      className="w-full px-4 py-2 border border-border rounded-md bg-card text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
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
                      className="w-full px-4 py-2 border border-border rounded-md bg-card text-foreground focus:outline-none focus:ring-2 focus:ring-primary resize-none h-16"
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
                      className="flex-1 py-2 px-4 border border-border rounded-md text-foreground hover:bg-card transition-colors font-medium"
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
                      className="flex-1 py-2 px-4 bg-primary text-primary-foreground rounded-md hover:brightness-95 transition-all font-medium disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      {staffResetLoading ? "Submitting..." : "Submit Request"}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Phone Login Form */}
          {!showPhoneCompletionModal && authMethod === "phone" && !isPhoneVerificationSent && (
            <form
              onSubmit={handlePhoneSubmit}
              className="flex flex-col gap-5 animate-scaleIn"
            >
              {/* Phone Input */}
              <div className="flex flex-col gap-2">
                <label
                  className="text-sm font-medium ml-2 text-foreground"
                  htmlFor="phone"
                >
                  Phone Number
                </label>
                <input
                  id="phone"
                  type="tel"
                  value={formatPhilippinePhoneDisplay(phoneNumber)}
                  onChange={(e) => {
                    setPhoneNumber(toPhilippineE164Phone(e.target.value));
                    if (errors.phone)
                      setErrors({ ...errors, phone: undefined });
                  }}
                  inputMode="tel"
                  maxLength={PHONE_PH_DISPLAY_MAX_LENGTH}
                  className={`w-full h-12 px-4 rounded-xl border ${
                    errors.phone
                      ? "border-red-500 focus:ring-red-500"
                      : "border-border focus:ring-primary"
                  } bg-card text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 transition-all duration-300 hover:border-gray-300 dark:hover:border-gray-700`}
                  placeholder="+1234567890"
                  disabled={phoneVerificationLoading}
                />
                {errors.phone && (
                  <p className="text-xs text-red-500 ml-2">{errors.phone}</p>
                )}
              </div>

              {/* Send Code Button */}
              <button
                type="submit"
                disabled={phoneVerificationLoading}
                className="w-full h-12 rounded-full bg-primary text-primary-foreground text-base font-bold hover:brightness-95 hover:scale-105 transition-all duration-300 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:brightness-100 disabled:hover:scale-100 flex items-center justify-center gap-2"
              >
                {phoneVerificationLoading ? (
                  <>
                    <Spinner size="sm" />
                    Sending code...
                  </>
                ) : (
                  "Send Verification Code"
                )}
              </button>
            </form>
          )}

          {/* Phone Verification Code Form */}
          {!showPhoneCompletionModal && authMethod === "phone" && isPhoneVerificationSent && (
            <form
              onSubmit={handleVerifyCode}
              className="flex flex-col gap-5 animate-scaleIn"
            >
              <div className="flex flex-col gap-2">
                <label
                  className="text-sm font-medium ml-2 text-foreground"
                  htmlFor="code"
                >
                  Verification Code
                </label>
                <input
                  id="code"
                  type="text"
                  value={verificationCode}
                  onChange={(e) => {
                    const value = e.target.value.replace(/\D/g, "").slice(0, 6);
                    setVerificationCode(value);
                    if (errors.code) setErrors({ ...errors, code: undefined });
                  }}
                  className={`w-full h-12 px-4 rounded-xl border text-center text-2xl tracking-widest ${
                    errors.code
                      ? "border-red-500 focus:ring-red-500"
                      : "border-border focus:ring-primary"
                  } bg-card text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 transition-all duration-300 hover:border-gray-300 dark:hover:border-gray-700`}
                  placeholder="000000"
                  maxLength={6}
                  disabled={isLoading}
                />
                {errors.code && (
                  <p className="text-xs text-red-500 ml-2">{errors.code}</p>
                )}
                <p className="text-xs text-muted-foreground ml-2">
                  Enter the 6-digit code sent to {phoneNumber}
                </p>
              </div>

              {/* Verify Button */}
              <button
                type="submit"
                disabled={isLoading}
                className="w-full h-12 rounded-full bg-primary text-primary-foreground text-base font-bold hover:brightness-95 hover:scale-105 transition-all duration-300 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:brightness-100 disabled:hover:scale-100 flex items-center justify-center gap-2"
              >
                {isLoading ? (
                  <>
                    <Spinner size="sm" />
                    Verifying...
                  </>
                ) : (
                  "Verify & Log In"
                )}
              </button>

              {/* Resend Code */}
              <button
                type="button"
                onClick={() => sendPhoneVerification(toPhilippineE164Phone(phoneNumber))}
                disabled={phoneVerificationLoading}
                className="text-sm text-primary hover:underline transition-all duration-300 disabled:opacity-50"
              >
                Resend verification code
              </button>
            </form>
          )}

          {/* Divider - Only show for non-admin login */}
          {!showPhoneCompletionModal && authMethod !== "admin" && (
            <div className="relative my-6">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-border"></div>
              </div>
              <div className="relative flex justify-center text-sm">
                <span className="px-4 bg-background text-muted-foreground">
                  Or continue with
                </span>
              </div>
            </div>
          )}

          {/* Social Login Buttons - Only show for non-admin login */}
          {!showPhoneCompletionModal && authMethod !== "admin" && (
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                className="h-12 flex items-center justify-center gap-2 rounded-xl border border-border bg-card text-foreground hover:border-primary hover:scale-105 transition-all duration-300"
              >
                <svg className="size-5" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                <span className="text-sm font-medium">Google</span>
              </button>
              <button
                type="button"
                onClick={handleFacebookSignIn}
                className="h-12 flex items-center justify-center gap-2 rounded-xl border border-border bg-card text-foreground hover:border-primary hover:scale-105 transition-all duration-300"
              >
                <svg className="size-5" viewBox="0 0 24 24">
                  <path
                    fill="#1877F2"
                    d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"
                  />
                </svg>
                <span className="text-sm font-medium">Facebook</span>
              </button>
            </div>
          )}

          {/* Sign Up Link - Only show for non-admin login */}
          {!showPhoneCompletionModal && authMethod !== "admin" && (
            <p className="text-center text-sm text-muted-foreground mt-6">
              Don't have an account?{" "}
              <Link
                to="/signup"
                className="text-primary font-semibold hover:underline"
              >
                Sign up
              </Link>
            </p>
          )}
        </div>
      </div>

      {/* Right Section: Image/Branding */}
      <div className="hidden lg:flex lg:w-[55%] bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 items-center justify-center p-12 animate-slideInRight relative overflow-hidden">
        {/* Decorative elements */}
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute -top-24 -right-24 w-96 h-96 bg-primary/10 rounded-full blur-3xl"></div>
          <div className="absolute -bottom-24 -left-24 w-80 h-80 bg-blue-500/10 rounded-full blur-3xl"></div>
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] border border-white/[0.03] rounded-full"></div>
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[350px] h-[350px] border border-white/[0.05] rounded-full"></div>
        </div>

        <div className="relative z-10 max-w-md space-y-10">
          <div className="space-y-4 text-center">
            <h2 className="text-4xl font-bold text-white">
              Design Something <span className="text-primary">Amazing</span>
            </h2>
            <p className="text-slate-300 text-lg leading-relaxed">
              Join thousands of creators making personalized products that stand
              out.
            </p>
          </div>

          {/* Feature highlights */}
          <div className="space-y-4">
            {[
              {
                icon: "🎨",
                title: "Easy Design Tools",
                desc: "Intuitive drag-and-drop editor",
              },
              {
                icon: "⚡",
                title: "Fast Turnaround",
                desc: "Orders shipped within 3-5 days",
              },
              {
                icon: "✨",
                title: "Premium Quality",
                desc: "Industry-leading print quality",
              },
            ].map((f, i) => (
              <div
                key={i}
                className="flex items-center gap-4 p-4 rounded-xl bg-white/[0.05] border border-white/[0.08] backdrop-blur-sm"
              >
                <span className="text-2xl">{f.icon}</span>
                <div>
                  <p className="font-semibold text-white text-sm">{f.title}</p>
                  <p className="text-slate-400 text-xs">{f.desc}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Testimonial */}
          <div className="p-5 rounded-2xl bg-white/[0.05] border border-white/[0.08] backdrop-blur-sm">
            <div className="flex gap-0.5 mb-3">
              {[...Array(5)].map((_, i) => (
                <svg
                  key={i}
                  className="w-4 h-4 fill-yellow-400"
                  viewBox="0 0 20 20"
                >
                  <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                </svg>
              ))}
            </div>
            <p className="text-slate-300 text-sm leading-relaxed mb-3">
              "The easiest platform I've used for custom merch. The quality
              exceeded my expectations!"
            </p>
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center text-xs font-bold text-primary">
                EF
              </div>
              <div>
                <p className="text-white text-xs font-semibold">Emily Foster</p>
                <p className="text-slate-500 text-xs">Graphic Designer</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Forgot Password Modal */}
      <ForgotPasswordModal
        isOpen={forgotPasswordOpen}
        onClose={() => setForgotPasswordOpen(false)}
        onSubmit={handleForgotPassword}
      />
    </div>
  );
};

export default Login;
