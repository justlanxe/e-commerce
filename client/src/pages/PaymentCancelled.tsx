import React, { useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { usePageTitle } from "../hooks/usePageTitle";
import { XCircle, ArrowLeft, Package } from "lucide-react";
import Header from "../components/Header";
import Footer from "../components/Footer";

const PaymentCancelled: React.FC = () => {
  usePageTitle("Payment Cancelled");
  const [searchParams] = useSearchParams();
  const orderId = searchParams.get("order_id") || "";

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="relative flex min-h-screen flex-col">
      <Header />
      <main className="flex-1 bg-background flex items-center justify-center py-16 px-4">
        <div className="max-w-lg w-full text-center space-y-6">
          <div className="flex justify-center">
            <div className="w-20 h-20 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center">
              <XCircle className="w-10 h-10 text-amber-600 dark:text-amber-400" />
            </div>
          </div>

          <h1 className="text-3xl font-bold text-foreground">
            Payment Cancelled
          </h1>

          <p className="text-muted-foreground">
            Your payment was not completed. Don&apos;t worry — your order has been saved and you can pay for it anytime from your dashboard.
          </p>

          {orderId && (
            <div className="bg-card border border-border rounded-xl p-4">
              <p className="text-sm text-muted-foreground">
                Your order is saved with status <span className="font-semibold text-foreground">Pending</span>. You can retry payment from your orders page.
              </p>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-4">
            <Link
              to="/dashboard"
              className="inline-flex items-center justify-center gap-2 h-11 px-6 rounded-full bg-primary text-primary-foreground font-semibold hover:brightness-95 transition-all"
            >
              <Package className="w-4 h-4" />
              Go to My Orders
            </Link>
            <Link
              to="/cart"
              className="inline-flex items-center justify-center gap-2 h-11 px-6 rounded-full border border-border text-foreground font-semibold hover:bg-muted transition-all"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Cart
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default PaymentCancelled;
