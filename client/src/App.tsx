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
import HomeV2 from "./pages/HomeV2";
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
import boatLogo from "./assets/KST LOGO.png";
import "./index.css";

const SPLASH_DURATION_MS = 800;

function App() {
  const [showStartupLoader, setShowStartupLoader] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setShowStartupLoader(false);
    }, SPLASH_DURATION_MS);

    return () => window.clearTimeout(timer);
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
                <Route path="/" element={<HomeV2 />} />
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
