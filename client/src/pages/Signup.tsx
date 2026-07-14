import React, { useState, useEffect } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft, Phone, Mail } from "lucide-react";
import { usePageTitle } from "../hooks/usePageTitle";
import { useToast } from "../context/ToastContext";
import { useAuth } from "../context/AuthContext";
import { Spinner } from "../components/ui/Loading";
import { apiService } from "../services/api";
import {
  formatPhilippinePhoneDisplay,
  isValidPhilippineE164Phone,
  PHONE_PH_DISPLAY_MAX_LENGTH,
  PHONE_PH_ERROR,
  toPhilippineE164Phone,
} from "../lib/phoneValidation";

type AuthMethod = "email" | "phone";

interface SignupErrors {
  firstName?: string;
  lastName?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
  phone?: string;
  code?: string;
}

interface SignupNavigationState {
  from?: {
    pathname?: string;
  };
}

const Signup: React.FC = () => {
  usePageTitle("Sign Up");

  const [sideStats, setSideStats] = useState<{
    customers: string;
    rating: string;
    products: string;
  } | null>(null);

  useEffect(() => {
    apiService.getStorefrontSettings().then((settings) => {
      const customerCount =
        settings.trust_stats_overrides.happy_customers ??
        settings.total_customers;
      const compact = (n: number) => {
        if (n === 0) return "0";
        const f = new Intl.NumberFormat("en-US", {
          notation: "compact",
          maximumFractionDigits: 1,
        }).format(n);
        return f.endsWith("+") ? f : `${f}+`;
      };
      setSideStats({
        customers: compact(customerCount),
        rating: settings.average_rating > 0 ? settings.average_rating.toFixed(1) : "—",
        products: compact(settings.total_products),
      });
    }).catch(() => {
    });
  }, []);

  const [authMethod, setAuthMethod] = useState<AuthMethod>("email");
  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    email: "",
    password: "",
    confirmPassword: "",
    phone: "",
  });
  const [phoneNumber, setPhoneNumber] = useState("");
  const [verificationCode, setVerificationCode] = useState("");
  const [errors, setErrors] = useState<SignupErrors>({});
  const [isLoading, setIsLoading] = useState(false);

  const { addToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const {
    user,
    signUpWithEmail,
    signInWithGoogle,
    signInWithFacebook,
    sendPhoneVerification,
    verifyPhoneCode,
    signOut,
    isPhoneVerificationSent,
    phoneVerificationLoading,
    error: authError,
    clearError,
  } = useAuth();

  // Redirect if already logged in — block staff accounts
  useEffect(() => {
    if (user) {
      // Wait until the staff-vs-customer check is definitive.
      if (!user.adminStatusResolved) {
        return;
      }
      if (user.isAdmin) {
        void signOut();
        addToast("Staff accounts must use the Staff Portal to sign in.", "error");
        return;
      }
      const from =
        (location.state as SignupNavigationState | undefined)?.from
          ?.pathname || "/";
      navigate(from, { replace: true });
    }
  }, [user, navigate, location, signOut, addToast]);

  // Show auth errors as toasts
  useEffect(() => {
    if (authError) {
      addToast(authError, "error");
      clearError();
    }
  }, [authError, addToast, clearError]);

  const validateEmailForm = () => {
    const newErrors: SignupErrors = {};

    if (!formData.firstName.trim()) {
      newErrors.firstName = "First name is required";
    }

    if (!formData.lastName.trim()) {
      newErrors.lastName = "Last name is required";
    }

    if (!formData.email) {
      newErrors.email = "Email is required";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = "Please enter a valid email address";
    }

    if (!formData.password) {
      newErrors.password = "Password is required";
    } else if (formData.password.length < 8) {
      newErrors.password = "Password must be at least 8 characters";
    }

    const normalizedPhone = toPhilippineE164Phone(formData.phone);
    if (!normalizedPhone) {
      newErrors.phone = "Phone number is required";
    } else if (!isValidPhilippineE164Phone(normalizedPhone)) {
      newErrors.phone = PHONE_PH_ERROR;
    }

    if (formData.confirmPassword !== formData.password) {
      newErrors.confirmPassword = "Passwords do not match";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const validatePhoneForm = () => {
    const newErrors: SignupErrors = {};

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
    const newErrors: SignupErrors = {};

    if (!verificationCode) {
      newErrors.code = "Verification code is required";
    } else if (!/^\d{6}$/.test(verificationCode)) {
      newErrors.code = "Please enter a 6-digit code";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    const nextValue = name === "phone" ? toPhilippineE164Phone(value) : value;
    setFormData((prev) => ({
      ...prev,
      [name]: nextValue,
    }));
    if (errors[name as keyof SignupErrors]) {
      setErrors((prev) => ({
        ...prev,
        [name]: undefined,
      }));
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateEmailForm()) {
      addToast("Please fix the errors below", "error");
      return;
    }

    setIsLoading(true);
    try {
      const displayName = `${formData.firstName.trim()} ${formData.lastName.trim()}`;
      await signUpWithEmail(
        formData.email,
        formData.password,
        displayName,
        toPhilippineE164Phone(formData.phone),
      );
      addToast("Account created successfully! You can now log in.", "success");
      navigate("/login", {
        replace: true,
        state: {
          email: formData.email,
          verificationRequired: true,
        },
      });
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
      addToast("Account created successfully!", "success");
    } catch {
      // Error is handled by auth context
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    try {
      await signInWithGoogle();
      addToast("Account created successfully!", "success");
    } catch {
      // Error is handled by auth context
    }
  };

  const handleFacebookSignIn = async () => {
    try {
      await signInWithFacebook();
      addToast("Account created successfully!", "success");
    } catch {
      // Error is handled by auth context
    }
  };

  return (
    <div className="flex min-h-screen w-full flex-col lg:flex-row bg-background overflow-x-hidden lg:overflow-hidden">
      {/* Left Section: Form */}
      <div className="flex w-full flex-col px-4 pt-20 pb-8 sm:px-6 sm:pt-24 lg:w-[45%] lg:justify-center lg:px-20 lg:py-12 xl:px-32 bg-background relative animate-fadeIn overflow-y-auto">
        {/* Back Button */}
        <Link
          to="/login"
          className="absolute top-5 right-4 sm:top-8 sm:right-8 lg:right-20 xl:right-32 inline-flex items-center justify-center size-10 rounded-full bg-card border border-border text-muted-foreground hover:text-foreground hover:bg-primary/10 hover:border-primary transition-all duration-300 animate-slideInRight group"
          aria-label="Go back to login"
          title="Back to login"
        >
          <ArrowLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform duration-300" />
        </Link>

        <div className="flex flex-col max-w-[480px] w-full mx-auto">
          {/* Text Content */}
          <div className="mb-6 animate-slideInUp">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight mb-3 text-foreground">
              Create Account
            </h1>
            <p className="text-muted-foreground text-base leading-relaxed">
              Join us to start designing and customizing products. Email sign-up
              requires verification before first login.
            </p>
          </div>

          {/* Auth Method Tabs */}
          <div className="flex gap-2 mb-6 animate-scaleIn">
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
          </div>

          {/* Invisible reCAPTCHA container */}
          <div id="recaptcha-container"></div>

          {/* Email Signup Form */}
          {authMethod === "email" && (
            <form
              onSubmit={handleEmailSubmit}
              className="flex flex-col gap-5 animate-scaleIn"
            >
              {/* Name Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-2">
                  <label
                    className="text-sm font-medium ml-2 text-foreground"
                    htmlFor="firstName"
                  >
                    First Name *
                  </label>
                  <input
                    id="firstName"
                    type="text"
                    name="firstName"
                    value={formData.firstName}
                    onChange={handleChange}
                    className={`w-full h-12 px-4 rounded-xl border ${
                      errors.firstName
                        ? "border-red-500 focus:ring-red-500"
                        : "border-border focus:ring-primary"
                    } bg-card text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 transition-all duration-300 hover:border-gray-300 dark:hover:border-gray-700`}
                    placeholder="John"
                    disabled={isLoading}
                  />
                  {errors.firstName && (
                    <p className="text-xs text-red-500 ml-2">{errors.firstName}</p>
                  )}
                </div>

                <div className="flex flex-col gap-2">
                  <label
                    className="text-sm font-medium ml-2 text-foreground"
                    htmlFor="lastName"
                  >
                    Last Name *
                  </label>
                  <input
                    id="lastName"
                    type="text"
                    name="lastName"
                    value={formData.lastName}
                    onChange={handleChange}
                    className={`w-full h-12 px-4 rounded-xl border ${
                      errors.lastName
                        ? "border-red-500 focus:ring-red-500"
                        : "border-border focus:ring-primary"
                    } bg-card text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 transition-all duration-300 hover:border-gray-300 dark:hover:border-gray-700`}
                    placeholder="Doe"
                    disabled={isLoading}
                  />
                  {errors.lastName && (
                    <p className="text-xs text-red-500 ml-2">{errors.lastName}</p>
                  )}
                </div>
              </div>

              {/* Email Input */}
              <div className="flex flex-col gap-2">
                <label
                  className="text-sm font-medium ml-2 text-foreground"
                  htmlFor="email"
                >
                  Email Address *
                </label>
                <input
                  id="email"
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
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

              {/* Primary Phone Input */}
              <div className="flex flex-col gap-2">
                <label
                  className="text-sm font-medium ml-2 text-foreground"
                  htmlFor="phone"
                >
                  Primary Phone Number *
                </label>
                <input
                  id="phone"
                  type="tel"
                  name="phone"
                  value={formatPhilippinePhoneDisplay(formData.phone)}
                  onChange={handleChange}
                  inputMode="tel"
                  maxLength={PHONE_PH_DISPLAY_MAX_LENGTH}
                  className={`w-full h-12 px-4 rounded-xl border ${
                    errors.phone
                      ? "border-red-500 focus:ring-red-500"
                      : "border-border focus:ring-primary"
                  } bg-card text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 transition-all duration-300 hover:border-gray-300 dark:hover:border-gray-700`}
                  placeholder="+639171234567"
                  disabled={isLoading}
                />
                {errors.phone && (
                  <p className="text-xs text-red-500 ml-2">{errors.phone}</p>
                )}
              </div>

              {/* Password Input */}
              <div className="flex flex-col gap-2">
                <label
                  className="text-sm font-medium ml-2 text-foreground"
                  htmlFor="password"
                >
                  Password *
                </label>
                <input
                  id="password"
                  type="password"
                  name="password"
                  value={formData.password}
                  onChange={handleChange}
                  className={`w-full h-12 px-4 rounded-xl border ${
                    errors.password
                      ? "border-red-500 focus:ring-red-500"
                      : "border-border focus:ring-primary"
                  } bg-card text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 transition-all duration-300 hover:border-gray-300 dark:hover:border-gray-700`}
                  placeholder="At least 8 characters"
                  disabled={isLoading}
                />
                {errors.password && (
                  <p className="text-xs text-red-500 ml-2">{errors.password}</p>
                )}
              </div>

              {/* Confirm Password Input */}
              <div className="flex flex-col gap-2">
                <label
                  className="text-sm font-medium ml-2 text-foreground"
                  htmlFor="confirmPassword"
                >
                  Confirm Password *
                </label>
                <input
                  id="confirmPassword"
                  type="password"
                  name="confirmPassword"
                  value={formData.confirmPassword}
                  onChange={handleChange}
                  className={`w-full h-12 px-4 rounded-xl border ${
                    errors.confirmPassword
                      ? "border-red-500 focus:ring-red-500"
                      : "border-border focus:ring-primary"
                  } bg-card text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 transition-all duration-300 hover:border-gray-300 dark:hover:border-gray-700`}
                  placeholder="Confirm your password"
                  disabled={isLoading}
                />
                {errors.confirmPassword && (
                  <p className="text-xs text-red-500 ml-2">
                    {errors.confirmPassword}
                  </p>
                )}
              </div>

              {/* Terms Agreement */}
              <label className="flex items-start gap-2 cursor-pointer text-foreground hover:text-primary transition-colors duration-300 text-sm">
                <input
                  type="checkbox"
                  className="mt-0.5 rounded border-border transition-colors duration-200 cursor-pointer"
                  required
                />
                <span>
                  I agree to the{" "}
                  <Link to="/terms" className="text-primary hover:underline">
                    Terms of Service
                  </Link>{" "}
                  and{" "}
                  <Link to="/privacy" className="text-primary hover:underline">
                    Privacy Policy
                  </Link>
                </span>
              </label>

              {/* Signup Button */}
              <button
                type="submit"
                disabled={isLoading}
                className="w-full h-12 rounded-full bg-primary text-primary-foreground text-base font-bold hover:brightness-95 hover:scale-105 transition-all duration-300 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:brightness-100 disabled:hover:scale-100 flex items-center justify-center gap-2"
              >
                {isLoading ? (
                  <>
                    <Spinner size="sm" />
                    Creating Account...
                  </>
                ) : (
                  "Create Account"
                )}
              </button>
            </form>
          )}

          {/* Phone Signup Form */}
          {authMethod === "phone" && !isPhoneVerificationSent && (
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

              {/* Terms Agreement */}
              <label className="flex items-start gap-2 cursor-pointer text-foreground hover:text-primary transition-colors duration-300 text-sm">
                <input
                  type="checkbox"
                  className="mt-0.5 rounded border-border transition-colors duration-200 cursor-pointer"
                  required
                />
                <span>
                  I agree to the{" "}
                  <Link to="/terms" className="text-primary hover:underline">
                    Terms of Service
                  </Link>{" "}
                  and{" "}
                  <Link to="/privacy" className="text-primary hover:underline">
                    Privacy Policy
                  </Link>
                </span>
              </label>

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
          {authMethod === "phone" && isPhoneVerificationSent && (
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
                  "Verify & Create Account"
                )}
              </button>

              {/* Resend Code */}
              <button
                type="button"
                onClick={() => sendPhoneVerification(phoneNumber)}
                disabled={phoneVerificationLoading}
                className="text-sm text-primary hover:underline transition-all duration-300 disabled:opacity-50"
              >
                Resend verification code
              </button>
            </form>
          )}

          {/* Divider */}
          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-border"></div>
            </div>
            <div className="relative flex justify-center text-sm">
              <span className="px-4 bg-background text-muted-foreground">
                Or sign up with
              </span>
            </div>
          </div>

          {/* Social Login Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
        </div>
      </div>

      {/* Right Section: Image/Branding */}
      <div className="hidden lg:flex lg:w-[55%] bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 items-center justify-center p-8 xl:p-12 animate-slideInRight relative overflow-hidden">
        {/* Decorative elements */}
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute -top-24 -right-24 w-96 h-96 bg-primary/10 rounded-full blur-3xl"></div>
          <div className="absolute -bottom-24 -left-24 w-80 h-80 bg-purple-500/10 rounded-full blur-3xl"></div>
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] border border-white/[0.03] rounded-full"></div>
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[350px] h-[350px] border border-white/[0.05] rounded-full"></div>
        </div>

        <div className="relative z-10 max-w-md space-y-8 xl:space-y-10">
          <div className="space-y-4 text-center">
            <h2 className="text-3xl xl:text-4xl font-bold text-white">
              Join Our <span className="text-primary">Community</span>
            </h2>
            <p className="text-slate-300 text-base xl:text-lg leading-relaxed">
              Create personalized products that express your unique style.
            </p>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-3 gap-4">
            {([
              { value: sideStats?.customers, label: "Creators" },
              { value: sideStats?.rating, label: "Rating" },
              { value: sideStats?.products, label: "Products" },
            ] as { value: string | undefined; label: string }[]).map((stat, i) => (
              <div
                key={i}
                className="text-center p-4 rounded-xl bg-white/[0.05] border border-white/[0.08]"
              >
                <p className="text-2xl font-bold text-white">
                  {stat.value ?? "—"}
                </p>
                <p className="text-xs text-slate-400 mt-1">{stat.label}</p>
              </div>
            ))}
          </div>

          {/* Feature list */}
          <div className="space-y-3">
            {[
              "Free to start — no credit card required",
              "Access to premium design templates",
              "Worldwide shipping on all orders",
              "24/7 customer support",
            ].map((item, i) => (
              <div key={i} className="flex items-center gap-3">
                <div className="w-5 h-5 rounded-full bg-primary/20 flex items-center justify-center flex-shrink-0">
                  <svg
                    className="w-3 h-3 text-primary"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={3}
                      d="M5 13l4 4L19 7"
                    />
                  </svg>
                </div>
                <span className="text-slate-300 text-sm">{item}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Signup;
