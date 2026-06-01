import { useEffect, useState } from "react";
import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { CartProvider } from "./context/CartContext";
import { WishlistProvider } from "./context/WishlistContext";
import { ToastProvider } from "./context/ToastContext";
import ProtectedRoute, {
  AdminProtectedRoute,
} from "./components/ProtectedRoute";
import SessionManager from "./components/SessionManager";
import Home from "./pages/Home";
import Category from "./pages/Category";
import Product from "./pages/Product";
import ProductReviews from "./pages/ProductReviews";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import Editor from "./pages/Editor";
import Cart from "./pages/Cart";
import Wishlist from "./pages/Wishlist";
import Checkout from "./pages/Checkout";
import PaymentSuccess from "./pages/PaymentSuccess";
import PaymentCancelled from "./pages/PaymentCancelled";
import Dashboard from "./pages/Dashboard";
import Purchases from "./pages/Purchases";
import ContactUs from "./pages/ContactUs";
import ShippingInfo from "./pages/ShippingInfo";
import Returns from "./pages/Returns";
import FAQ from "./pages/FAQ";
import PrivacyPolicy from "./pages/PrivacyPolicy";
import TermsOfService from "./pages/TermsOfService";
import SearchResults from "./pages/SearchResults";
import NotFound from "./pages/NotFound";
import { AdminLayout } from "./pages/admin/AdminLayout";
import AdminLogin from "./pages/admin/AdminLogin";
import ForcePasswordChange from "./pages/ForcePasswordChange";
import { apiService } from "./services/api";
import boatLogo from "./assets/KST LOGO.png";
import "./index.css";

const STARTUP_MIN_VISIBLE_MS = 900;
const STARTUP_MAX_WAIT_MS = 9000;
const STARTUP_IMAGE_TIMEOUT_MS = 3500;

const sleep = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

const withTimeout = async <T,>(promise: Promise<T>, timeoutMs: number): Promise<T> => {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => {
      window.setTimeout(() => reject(new Error("timeout")), timeoutMs);
    }),
  ]);
};

const preloadImage = (src: string): Promise<void> => {
  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;

    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };

    const timer = window.setTimeout(finish, STARTUP_IMAGE_TIMEOUT_MS);
    img.onload = () => {
      window.clearTimeout(timer);
      finish();
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      finish();
    };
    img.src = src;
  });
};

const waitForWindowLoad = (): Promise<void> => {
  if (document.readyState === "complete") {
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    const onLoad = () => {
      window.removeEventListener("load", onLoad);
      resolve();
    };
    window.addEventListener("load", onLoad);
  });
};

const extractPreloadImageUrls = (settings: unknown): string[] => {
  if (!settings || typeof settings !== "object") {
    return [];
  }

  const heroCategories = (settings as { hero_categories?: unknown[] }).hero_categories;
  if (!Array.isArray(heroCategories)) {
    return [];
  }

  return heroCategories
    .map((item) =>
      item && typeof item === "object"
        ? String((item as { image_url?: string }).image_url || "").trim()
        : "",
    )
    .filter((value) => value.startsWith("http://") || value.startsWith("https://"))
    .slice(0, 4);
};

function App() {
  const [showStartupLoader, setShowStartupLoader] = useState(true);
  const [loaderMessage, setLoaderMessage] = useState("Starting storefront...");

  useEffect(() => {
    let isCancelled = false;

    const bootstrap = async () => {
      const startedAt = Date.now();

      try {
        setLoaderMessage("Loading app shell...");
        await waitForWindowLoad();

        setLoaderMessage("Getting everything ready...");
        const storefrontSettingsPromise = apiService.getStorefrontSettings();
        const bootstrapRequests = Promise.allSettled([
          apiService.checkHealth(),
          apiService.getCategories(),
          apiService.getProductsPaginated({ page: 1, page_size: 12 }),
          storefrontSettingsPromise,
        ]);

        const bootstrapResult = await withTimeout(
          bootstrapRequests,
          STARTUP_MAX_WAIT_MS,
        );

        const settingsResult = bootstrapResult[3];
        if (settingsResult?.status === "fulfilled") {
          const imageUrls = extractPreloadImageUrls(settingsResult.value);
          if (imageUrls.length > 0) {
            setLoaderMessage("Preparing images...");
            await Promise.allSettled(imageUrls.map((url) => preloadImage(url)));
          }
        }
      } catch {
        // Never trap users on splash if a host request is slow.
      }

      const elapsed = Date.now() - startedAt;
      if (elapsed < STARTUP_MIN_VISIBLE_MS) {
        await sleep(STARTUP_MIN_VISIBLE_MS - elapsed);
      }

      if (!isCancelled) {
        setShowStartupLoader(false);
      }
    };

    bootstrap();

    return () => {
      isCancelled = true;
    };
  }, []);

  if (showStartupLoader) {
    return (
      <div className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-background">
        <div className="relative flex items-center justify-center">
          <div className="kst-loader-ring absolute h-24 w-24 rounded-full border-2 border-primary/20 border-t-primary" />
          <img
            src={boatLogo}
            alt="KST logo"
            className="kst-loader-logo h-14 w-14 object-contain"
          />
        </div>
        <p className="mt-5 text-sm text-muted-foreground">{loaderMessage}</p>
      </div>
    );
  }

  return (
    <ToastProvider>
      <AuthProvider>
        <CartProvider>
          <WishlistProvider>
            <Router>
              <SessionManager />
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/search" element={<SearchResults />} />
                <Route path="/category/:categoryName" element={<Category />} />
                <Route path="/product/:productSlug" element={<Product />} />
                <Route path="/product/:productSlug/reviews" element={<ProductReviews />} />
                <Route path="/login" element={<Login />} />
                <Route path="/signup" element={<Signup />} />
                <Route
                  path="/dashboard"
                  element={
                    <ProtectedRoute>
                      <Dashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/purchases"
                  element={
                    <ProtectedRoute>
                      <Purchases />
                    </ProtectedRoute>
                  }
                />
                <Route path="/design" element={<Editor />} />
                <Route path="/cart" element={<Cart />} />
                <Route path="/wishlist" element={<Wishlist />} />
                <Route path="/checkout" element={<Checkout />} />
                <Route path="/payment/success" element={<PaymentSuccess />} />
                <Route path="/payment/cancelled" element={<PaymentCancelled />} />
                <Route path="/contact" element={<ContactUs />} />
                <Route path="/shipping" element={<ShippingInfo />} />
                <Route path="/returns" element={<Returns />} />
                <Route path="/faq" element={<FAQ />} />
                <Route path="/privacy" element={<PrivacyPolicy />} />
                <Route path="/terms" element={<TermsOfService />} />
                <Route path="/change-password" element={<ForcePasswordChange />} />
                <Route path="/admin/login" element={<AdminLogin />} />
                <Route
                  path="/admin/*"
                  element={
                    <AdminProtectedRoute>
                      <AdminLayout />
                    </AdminProtectedRoute>
                  }
                />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Router>
          </WishlistProvider>
        </CartProvider>
      </AuthProvider>
    </ToastProvider>
  );
}

export default App;
