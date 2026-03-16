import React, { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  CreditCard,
  Building,
  Smartphone,
  Lock,
  Loader2,
} from "lucide-react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { useCart } from "../context/CartContext";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { apiService } from "../services/api";

const Checkout: React.FC = () => {
  const {
    cartItems,
    selectedCartItemIds,
    refreshCart,
    isLoading: cartLoading,
  } = useCart();
  const { user } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  // Form states
  const [billingInfo, setBillingInfo] = useState({
    firstName: "",
    lastName: "",
    email: user?.email || "",
    phone: "",
    address: "",
    city: "",
    province: "",
    zipCode: "",
    country: "Philippines",
  });

  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(
    null,
  );
  const [addressLoading, setAddressLoading] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState("gcash");
  const [isProcessing, setIsProcessing] = useState(false);
  const orderPlacedRef = useRef(false);

  // Redirect if cart is empty (after loading completes), but not after placing an order
  useEffect(() => {
    const selectedItems = cartItems.filter(
      (item) =>
        selectedCartItemIds.has(item.id) &&
        item.isAvailable !== false &&
        !(typeof item.availableStock === "number" && item.quantity > item.availableStock),
    );

    if (!cartLoading && selectedItems.length === 0 && !orderPlacedRef.current) {
      navigate("/cart");
    }
  }, [cartItems, selectedCartItemIds, cartLoading, navigate]);

  // Scroll to top
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    void refreshCart();
  }, [refreshCart]);

  // Load user's default address and pre-fill billing info
  useEffect(() => {
    const loadDefaultAddress = async () => {
      try {
        setAddressLoading(true);
        const addresses = await apiService.addresses.getAll();
        const defaultAddr = addresses.find((a) => a.is_default) || addresses[0];

        if (defaultAddr) {
          // Split recipient_name into first/last name
          const nameParts = defaultAddr.recipient_name.trim().split(/\s+/);
          const firstName = nameParts[0] || "";
          const lastName = nameParts.slice(1).join(" ") || "";

          setSelectedAddressId(defaultAddr.id);
          setBillingInfo((prev) => ({
            ...prev,
            firstName,
            lastName,
            email: user?.email || prev.email,
            phone: defaultAddr.phone || prev.phone,
            address: defaultAddr.street_address
              ? `${defaultAddr.street_address}, ${defaultAddr.barangay}`
              : prev.address,
            city: defaultAddr.city || prev.city,
            province:
              defaultAddr.province || defaultAddr.region || prev.province,
            zipCode: defaultAddr.postal_code || prev.zipCode,
            country: defaultAddr.country || "Philippines",
          }));
        } else {
          // No saved address — still pre-fill email
          setBillingInfo((prev) => ({
            ...prev,
            email: user?.email || prev.email,
          }));
        }
      } catch (error) {
        console.error("Error loading default address:", error);
        // Still pre-fill email even if address fetch fails
        setBillingInfo((prev) => ({
          ...prev,
          email: user?.email || prev.email,
        }));
      } finally {
        setAddressLoading(false);
      }
    };

    if (user) {
      loadDefaultAddress();
    } else {
      setAddressLoading(false);
    }
  }, [user]);

  const checkoutItems = cartItems.filter(
    (item) =>
      selectedCartItemIds.has(item.id) &&
      item.isAvailable !== false &&
      !(typeof item.availableStock === "number" && item.quantity > item.availableStock),
  );

  const subtotal = checkoutItems.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  );
  const shipping = subtotal > 50 ? 0 : 5.99;
  const total = subtotal + shipping;

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
  ) => {
    const { name, value } = e.target;
    setBillingInfo((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent | React.MouseEvent) => {
    e.preventDefault();

    if (checkoutItems.length === 0) {
      addToast(
        "No available selected items for checkout.",
        "error",
      );
      return;
    }

    if (!selectedAddressId) {
      addToast(
        "No shipping address found. Please save an address in your profile first.",
        "error",
      );
      return;
    }

    setIsProcessing(true);

    try {
      const order = await apiService.createOrder({
        address_id: selectedAddressId,
        payment_method: paymentMethod,
        customer_notes: "",
        cart_item_ids: checkoutItems
          .map((item) => item.backendId)
          .filter((id): id is number => typeof id === "number"),
      });

      // Prevent the empty-cart redirect from firing after clearCart
      orderPlacedRef.current = true;

      await refreshCart();

      addToast(
        `Order ${order.order_number} placed successfully! You will receive a confirmation email shortly.`,
        "success",
      );
      if (order.skipped_items && order.skipped_items.length > 0) {
        addToast(
          `${order.skipped_items.length} item(s) were skipped because they are unavailable.`,
          "info",
        );
      }
      navigate("/dashboard");
    } catch (err: unknown) {
      const error = err as {
        response?: { data?: { error?: string; detail?: string } };
      };
      const message =
        error?.response?.data?.error ||
        error?.response?.data?.detail ||
        "Payment failed. Please try again.";
      addToast(message, "error");
    } finally {
      setIsProcessing(false);
    }
  };

  const philippinePaymentMethods = [
    {
      id: "gcash",
      name: "GCash",
      icon: Smartphone,
      description: "Pay with your GCash wallet",
      popular: true,
    },
    {
      id: "paymaya",
      name: "PayMaya",
      icon: CreditCard,
      description: "PayMaya digital wallet",
    },
    {
      id: "bpi",
      name: "BPI Online",
      icon: Building,
      description: "Bank of the Philippine Islands",
    },
    {
      id: "bdo",
      name: "BDO Online",
      icon: Building,
      description: "Banco de Oro",
    },
    {
      id: "unionbank",
      name: "UnionBank",
      icon: Building,
      description: "UnionBank of the Philippines",
    },
    {
      id: "card",
      name: "Credit/Debit Card",
      icon: CreditCard,
      description: "Visa, Mastercard, JCB",
    },
  ];

  const philippineProvinces = [
    "Metro Manila",
    "Cebu",
    "Davao del Sur",
    "Laguna",
    "Cavite",
    "Bulacan",
    "Rizal",
    "Pampanga",
    "Batangas",
    "Pangasinan",
    "Negros Occidental",
    "Iloilo",
    "Zambales",
    "Nueva Ecija",
    "Tarlac",
    "Misamis Oriental",
    "Bohol",
    "Leyte",
    "Cagayan de Oro",
    "Albay",
    "Camarines Sur",
    "Ilocos Norte",
    "Ilocos Sur",
    "La Union",
    "Benguet",
  ];

  return (
    <div className="relative flex min-h-screen flex-col">
      <Header />

      <main className="flex-1 bg-background">
        {/* Hero */}
        <section className="relative bg-gradient-to-br from-primary/5 via-background to-background border-b border-border overflow-hidden">
          <div className="absolute inset-0 pointer-events-none">
            <div className="absolute top-0 right-0 w-96 h-96 bg-primary/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/3"></div>
          </div>
          <div className="max-w-7xl mx-auto px-4 md:px-10 py-8 md:py-12 relative z-10">
            <Link
              to="/cart"
              className="inline-flex items-center gap-2 text-muted-foreground hover:text-primary transition-colors mb-4"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Cart
            </Link>
            <h1 className="text-3xl md:text-4xl font-bold text-foreground">
              Checkout
            </h1>
            <p className="text-muted-foreground mt-1">
              Complete your purchase securely
            </p>

            {/* Progress Steps */}
            <div className="flex items-center gap-3 mt-6">
              {["Cart", "Checkout", "Confirmation"].map((step, i) => (
                <div key={step} className="flex items-center gap-3">
                  <div
                    className={`flex items-center gap-2 ${i <= 1 ? "text-primary" : "text-muted-foreground"}`}
                  >
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${i <= 1 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}
                    >
                      {i < 1 ? (
                        <svg
                          className="w-3.5 h-3.5"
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
                      ) : (
                        i + 1
                      )}
                    </div>
                    <span className="text-sm font-medium hidden sm:inline">
                      {step}
                    </span>
                  </div>
                  {i < 2 && (
                    <div
                      className={`w-8 md:w-16 h-0.5 ${i < 1 ? "bg-primary" : "bg-border"}`}
                    ></div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>

        <div className="max-w-7xl mx-auto px-4 md:px-10 py-8 md:py-12">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Billing & Payment Form */}
            <div className="lg:col-span-2">
              <form onSubmit={handleSubmit} className="space-y-8">
                {/* Billing Information */}
                <div className="bg-card border border-border rounded-2xl p-6">
                  <h2 className="text-xl font-bold text-foreground mb-6">
                    Billing Information
                  </h2>

                  {addressLoading ? (
                    <div className="flex items-center justify-center py-8 gap-2 text-muted-foreground">
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>Loading your saved address...</span>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-foreground mb-2">
                          First Name *
                        </label>
                        <input
                          type="text"
                          name="firstName"
                          required
                          value={billingInfo.firstName}
                          onChange={handleInputChange}
                          className="w-full h-12 px-4 rounded-xl border border-border bg-background text-foreground focus:border-primary focus:ring-1 focus:ring-primary transition-all"
                          placeholder="Enter your first name"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-foreground mb-2">
                          Last Name *
                        </label>
                        <input
                          type="text"
                          name="lastName"
                          required
                          value={billingInfo.lastName}
                          onChange={handleInputChange}
                          className="w-full h-12 px-4 rounded-xl border border-border bg-background text-foreground focus:border-primary focus:ring-1 focus:ring-primary transition-all"
                          placeholder="Enter your last name"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-foreground mb-2">
                          Email Address *
                        </label>
                        <input
                          type="email"
                          name="email"
                          required
                          value={billingInfo.email}
                          onChange={handleInputChange}
                          className="w-full h-12 px-4 rounded-xl border border-border bg-background text-foreground focus:border-primary focus:ring-1 focus:ring-primary transition-all"
                          placeholder="Enter your email"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-foreground mb-2">
                          Phone Number *
                        </label>
                        <input
                          type="tel"
                          name="phone"
                          required
                          value={billingInfo.phone}
                          onChange={handleInputChange}
                          className="w-full h-12 px-4 rounded-xl border border-border bg-background text-foreground focus:border-primary focus:ring-1 focus:ring-primary transition-all"
                          placeholder="+63 xxx xxx xxxx"
                        />
                      </div>

                      <div className="md:col-span-2">
                        <label className="block text-sm font-medium text-foreground mb-2">
                          Address *
                        </label>
                        <input
                          type="text"
                          name="address"
                          required
                          value={billingInfo.address}
                          onChange={handleInputChange}
                          className="w-full h-12 px-4 rounded-xl border border-border bg-background text-foreground focus:border-primary focus:ring-1 focus:ring-primary transition-all"
                          placeholder="Enter your complete address"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-foreground mb-2">
                          City *
                        </label>
                        <input
                          type="text"
                          name="city"
                          required
                          value={billingInfo.city}
                          onChange={handleInputChange}
                          className="w-full h-12 px-4 rounded-xl border border-border bg-background text-foreground focus:border-primary focus:ring-1 focus:ring-primary transition-all"
                          placeholder="Enter your city"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-foreground mb-2">
                          Province *
                        </label>
                        <select
                          name="province"
                          required
                          value={billingInfo.province}
                          onChange={handleInputChange}
                          className="w-full h-12 px-4 rounded-xl border border-border bg-background text-foreground focus:border-primary focus:ring-1 focus:ring-primary transition-all"
                        >
                          <option value="">Select Province</option>
                          {philippineProvinces.map((province) => (
                            <option key={province} value={province}>
                              {province}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-foreground mb-2">
                          ZIP Code *
                        </label>
                        <input
                          type="text"
                          name="zipCode"
                          required
                          value={billingInfo.zipCode}
                          onChange={handleInputChange}
                          className="w-full h-12 px-4 rounded-xl border border-border bg-background text-foreground focus:border-primary focus:ring-1 focus:ring-primary transition-all"
                          placeholder="Enter ZIP code"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-foreground mb-2">
                          Country
                        </label>
                        <input
                          type="text"
                          name="country"
                          value={billingInfo.country}
                          readOnly
                          className="w-full h-12 px-4 rounded-xl border border-border bg-muted text-muted-foreground"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Payment Method */}
                <div className="bg-card border border-border rounded-2xl p-6">
                  <h2 className="text-xl font-bold text-foreground mb-6">
                    Payment Method
                  </h2>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {philippinePaymentMethods.map((method) => {
                      const IconComponent = method.icon;
                      return (
                        <div
                          key={method.id}
                          className={`relative p-4 border-2 rounded-xl cursor-pointer transition-all ${
                            paymentMethod === method.id
                              ? "border-primary bg-primary/5"
                              : "border-border hover:border-primary/50"
                          }`}
                          onClick={() => setPaymentMethod(method.id)}
                        >
                          {method.popular && (
                            <div className="absolute -top-2 -right-2 bg-primary text-primary-foreground text-xs px-2 py-1 rounded-full">
                              Popular
                            </div>
                          )}

                          <div className="flex items-center gap-3">
                            <IconComponent className="w-6 h-6 text-primary" />
                            <div className="flex-1">
                              <p className="font-semibold text-foreground">
                                {method.name}
                              </p>
                              <p className="text-sm text-muted-foreground">
                                {method.description}
                              </p>
                            </div>
                            <div
                              className={`w-4 h-4 rounded-full border-2 ${
                                paymentMethod === method.id
                                  ? "border-primary bg-primary"
                                  : "border-gray-300"
                              }`}
                            >
                              {paymentMethod === method.id && (
                                <div className="w-full h-full rounded-full bg-primary flex items-center justify-center">
                                  <div className="w-1.5 h-1.5 bg-white rounded-full"></div>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Security Notice */}
                <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-xl p-4">
                  <div className="flex items-center gap-3">
                    <Lock className="w-5 h-5 text-green-600" />
                    <div>
                      <p className="text-sm font-medium text-green-800 dark:text-green-300">
                        Secure Payment
                      </p>
                      <p className="text-xs text-green-600 dark:text-green-400">
                        Your payment information is encrypted and secure. We
                        never store your payment details.
                      </p>
                    </div>
                  </div>
                </div>
              </form>
            </div>

            {/* Order Summary */}
            <div className="lg:col-span-1">
              <div className="bg-card border border-border rounded-2xl p-6 sticky top-8">
                <h2 className="text-xl font-bold text-foreground mb-6">
                  Order Summary
                </h2>

                {/* Cart Items */}
                <div className="space-y-4 mb-6">
                  {checkoutItems.map((item) => (
                    <div key={item.id} className="flex gap-3">
                      <div className="w-16 h-16 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                        {item.image ? (
                          <img
                            src={item.image}
                            alt={item.name}
                            className="w-full h-full object-cover rounded-lg"
                          />
                        ) : (
                          <div className="text-primary text-xs">IMG</div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-foreground text-sm truncate">
                          {item.name}
                        </p>
                        {item.variant && (
                          <p className="text-xs text-muted-foreground">
                            {item.variant}
                          </p>
                        )}
                        {item.isPersonalized && (
                          <span className="inline-flex items-center gap-1 mt-0.5 px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 text-[10px] font-medium">
                            ✦ Personalized
                          </span>
                        )}
                        {item.designName && (
                          <p className="text-[11px] text-muted-foreground mt-1 truncate">
                            Design: {item.designName}
                          </p>
                        )}
                        <div className="flex items-center justify-between mt-1">
                          <span className="text-xs text-muted-foreground">
                            Qty: {item.quantity}
                          </span>
                          <span className="font-medium text-sm">
                            ₱{(item.price * item.quantity).toFixed(2)}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Order Totals */}
                <div className="space-y-3 mb-6">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Subtotal</span>
                    <span className="font-medium">₱{subtotal.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Shipping</span>
                    <span className="font-medium">₱{shipping.toFixed(2)}</span>
                  </div>
                  <div className="border-t border-border pt-3">
                    <div className="flex justify-between">
                      <span className="text-lg font-bold">Total</span>
                      <span className="text-xl font-bold text-primary">
                        ₱{total.toFixed(2)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Place Order Button */}
                <button
                  type="button"
                  disabled={isProcessing || checkoutItems.length === 0}
                  onClick={handleSubmit}
                  className="w-full h-12 rounded-full bg-primary text-primary-foreground text-base font-bold hover:brightness-95 hover:scale-105 transition-all mb-3 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
                >
                  {isProcessing ? (
                    <div className="flex items-center justify-center gap-2">
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                      Processing...
                    </div>
                  ) : (
                    `Place Order - ₱${total.toFixed(2)}`
                  )}
                </button>

                <p className="text-xs text-muted-foreground text-center">
                  By placing your order, you agree to our Terms of Service and
                  Privacy Policy.
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default Checkout;
