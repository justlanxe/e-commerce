import React, { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useToast } from "../context/ToastContext";
import { Spinner } from "../components/ui/Loading";
import boatLogo from "../assets/KST LOGO.png";

const Login: React.FC = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string }>(
    {}
  );
  const [isLoading, setIsLoading] = useState(false);
  const { addToast } = useToast();

  const validateForm = () => {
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

    if (!validateForm()) {
      addToast("Please fix the errors below", "error");
      return;
    }

    setIsLoading(true);
    try {
      // Simulate API call
      await new Promise((resolve) => setTimeout(resolve, 1500));
      addToast("Login successful!", "success");
      // In real app, redirect to dashboard or home
    } catch (error) {
      addToast("Login failed. Please try again.", "error");
    } finally {
      setIsLoading(false);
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
          className="absolute top-8 right-8 lg:right-20 xl:right-32 inline-flex items-center justify-center size-10 rounded-full bg-card border border-gray-200 dark:border-gray-800 text-muted-foreground hover:text-foreground hover:bg-primary/10 hover:border-primary transition-all duration-300 animate-slideInRight group"
          aria-label="Go back to home"
          title="Back to home"
        >
          <ArrowLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform duration-300" />
        </Link>

        <div className="flex flex-col max-w-[480px] w-full mx-auto mt-12 lg:mt-0">
          {/* Text Content */}
          <div className="mb-10 animate-slideInUp">
            <h1 className="text-4xl font-bold tracking-tight mb-3 text-foreground">
              Welcome Back
            </h1>
            <p className="text-muted-foreground text-base leading-relaxed">
              Log in to access your account and saved designs.
            </p>
          </div>

          {/* Form */}
          <form
            onSubmit={handleSubmit}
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
                  if (errors.email) setErrors({ ...errors, email: undefined });
                }}
                className={`w-full h-12 px-4 rounded-xl border ${
                  errors.email
                    ? "border-red-500 focus:ring-red-500"
                    : "border-gray-200 dark:border-gray-800 focus:ring-primary"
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
                    : "border-gray-200 dark:border-gray-800 focus:ring-primary"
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
                  className="rounded border-gray-200 dark:border-gray-800 transition-colors duration-200 cursor-pointer"
                />
                <span className="text-sm">Remember me</span>
              </label>
              <a
                href="#"
                className="text-sm text-primary hover:underline transition-all duration-300"
              >
                Forgot password?
              </a>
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

            {/* Divider */}
            <div className="relative my-4">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-gray-200 dark:border-gray-800"></div>
              </div>
              <div className="relative flex justify-center text-sm">
                <span className="px-4 bg-background text-muted-foreground">
                  Or continue with
                </span>
              </div>
            </div>

            {/* Social Login Buttons */}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                className="h-12 flex items-center justify-center gap-2 rounded-xl border border-gray-200 dark:border-gray-800 bg-card text-foreground hover:border-primary hover:scale-105 transition-all duration-300"
              >
                <svg className="size-5" viewBox="0 0 24 24">
                  <path
                    fill="currentColor"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="currentColor"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="currentColor"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="currentColor"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                <span className="text-sm font-medium">Google</span>
              </button>
              <button
                type="button"
                className="h-12 flex items-center justify-center gap-2 rounded-xl border border-gray-200 dark:border-gray-800 bg-card text-foreground hover:border-primary hover:scale-105 transition-all duration-300"
              >
                <svg className="size-5" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z" />
                </svg>
                <span className="text-sm font-medium">GitHub</span>
              </button>
            </div>

            {/* Sign Up Link */}
            <p className="text-center text-sm text-muted-foreground mt-4">
              Don't have an account?{" "}
              <Link
                to="/signup"
                className="text-primary font-semibold hover:underline"
              >
                Sign up
              </Link>
            </p>
          </form>
        </div>
      </div>

      {/* Right Section: Image/Branding */}
      <div className="hidden lg:flex lg:w-[55%] bg-gradient-to-br from-primary/20 via-primary/10 to-background items-center justify-center p-12 animate-slideInRight">
        <div className="max-w-lg space-y-6 text-center">
          <h2 className="text-4xl font-bold text-foreground">
            Design Something <span className="text-primary">Amazing</span>
          </h2>
          <p className="text-xl text-muted-foreground">
            Join thousands of creators making personalized products that stand
            out.
          </p>
        </div>
      </div>
    </div>
  );
};

export default Login;
