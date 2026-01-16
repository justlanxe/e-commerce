import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useToast } from "../context/ToastContext";
import { Spinner } from "../components/ui/Loading";
import boatLogo from "../assets/KST LOGO.png";

interface SignupErrors {
  name?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
}

const Signup: React.FC = () => {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  const [errors, setErrors] = useState<SignupErrors>({});
  const [isLoading, setIsLoading] = useState(false);
  const { addToast } = useToast();
  const navigate = useNavigate();

  const validateForm = () => {
    const newErrors: SignupErrors = {};

    if (!formData.name.trim()) {
      newErrors.name = "Name is required";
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

    if (formData.confirmPassword !== formData.password) {
      newErrors.confirmPassword = "Passwords do not match";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
    if (errors[name as keyof SignupErrors]) {
      setErrors((prev) => ({
        ...prev,
        [name]: undefined,
      }));
    }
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
      addToast(
        "Account created successfully! Redirecting to login...",
        "success"
      );
      setTimeout(() => navigate("/login"), 1500);
    } catch (error) {
      addToast("Signup failed. Please try again.", "error");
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
          className="absolute top-8 right-8 lg:right-20 xl:right-32 inline-flex items-center gap-2 text-muted-foreground hover:text-primary transition-colors duration-300 animate-slideInRight"
          aria-label="Go back"
        >
          <ArrowLeft className="w-5 h-5" />
          <span className="text-sm font-medium">Back</span>
        </Link>

        <div className="flex flex-col max-w-[480px] w-full mx-auto mt-12 lg:mt-0">
          {/* Text Content */}
          <div className="mb-10 animate-slideInUp">
            <h1 className="text-4xl font-bold tracking-tight mb-3 text-foreground">
              Create Account
            </h1>
            <p className="text-muted-foreground text-base leading-relaxed">
              Join us to start designing and customizing products.
            </p>
          </div>

          {/* Form */}
          <form
            onSubmit={handleSubmit}
            className="flex flex-col gap-5 animate-scaleIn"
          >
            {/* Name Input */}
            <div className="flex flex-col gap-2">
              <label
                className="text-sm font-medium ml-2 text-foreground"
                htmlFor="name"
              >
                Full Name *
              </label>
              <input
                id="name"
                type="text"
                name="name"
                value={formData.name}
                onChange={handleChange}
                className={`w-full h-12 px-4 rounded-xl border ${
                  errors.name
                    ? "border-red-500 focus:ring-red-500"
                    : "border-gray-200 dark:border-gray-800 focus:ring-primary"
                } bg-card text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 transition-all duration-300 hover:border-gray-300 dark:hover:border-gray-700`}
                placeholder="John Doe"
                disabled={isLoading}
              />
              {errors.name && (
                <p className="text-xs text-red-500 ml-2">{errors.name}</p>
              )}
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
                    : "border-gray-200 dark:border-gray-800 focus:ring-primary"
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
                    : "border-gray-200 dark:border-gray-800 focus:ring-primary"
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
            <label className="flex items-center gap-2 cursor-pointer text-foreground hover:text-primary transition-colors duration-300 text-sm">
              <input
                type="checkbox"
                className="rounded border-gray-200 dark:border-gray-800 transition-colors duration-200 cursor-pointer"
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

            {/* Login Link */}
            <p className="text-center text-sm text-muted-foreground mt-4">
              Already have an account?{" "}
              <Link
                to="/login"
                className="text-primary font-semibold hover:underline"
              >
                Log in
              </Link>
            </p>
          </form>
        </div>
      </div>

      {/* Right Section: Image/Branding */}
      <div className="hidden lg:flex lg:w-[55%] bg-gradient-to-br from-primary/20 via-primary/10 to-background items-center justify-center p-12 animate-slideInRight">
        <div className="max-w-lg space-y-6 text-center">
          <h2 className="text-4xl font-bold text-foreground">
            Join Our <span className="text-primary">Community</span>
          </h2>
          <p className="text-xl text-muted-foreground">
            Create personalized products that express your unique style. Start
            designing today.
          </p>
        </div>
      </div>
    </div>
  );
};

export default Signup;
