import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { usePageTitle } from "../hooks/usePageTitle";
import { CheckCircle, Loader2, Package, ArrowRight } from "lucide-react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { useAuth } from "../context/AuthContext";
import { apiService, type OrderResponse } from "../services/api";

const PaymentSuccess: React.FC = () => {
  usePageTitle("Payment Successful");
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const sessionId = searchParams.get("session_id") || "";

  const [order, setOrder] = useState<OrderResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    if (!sessionId || !user) {
      setLoading(false);
      return;
    }

    const verifyPayment = async () => {
      try {
        const verified = await apiService.verifyPaymongoPayment(sessionId);
        setOrder(verified);
      } catch {
        setError("We couldn't verify your payment right now, but don't worry — your order is being processed.");
      } finally {
        setLoading(false);
      }
    };

    verifyPayment();
  }, [sessionId, user]);

  return (
    <div className="relative flex min-h-screen flex-col">
      <Header />
      <main className="flex-1 bg-background flex items-center justify-center py-16 px-4">
        <div className="max-w-lg w-full text-center space-y-6">
          {loading ? (
            <div className="flex flex-col items-center gap-4">
              <Loader2 className="w-12 h-12 text-primary animate-spin" />
              <p className="text-muted-foreground">Verifying your payment...</p>
            </div>
          ) : (
            <>
              <div className="flex justify-center">
                <div className="w-20 h-20 rounded-full bg-green-100 dark:bg-green-900/30 flex items-center justify-center">
                  <CheckCircle className="w-10 h-10 text-green-600 dark:text-green-400" />
                </div>
              </div>

              <h1 className="text-3xl font-bold text-foreground">
                Payment Successful!
              </h1>

              {order ? (
                <div className="space-y-4">
                  <p className="text-muted-foreground">
                    Your order <span className="font-semibold text-foreground">{order.order_number}</span> has been confirmed and paid.
                  </p>

                  <div className="bg-card border border-border rounded-xl p-4 text-left space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Order Number</span>
                      <span className="font-medium">{order.order_number}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Status</span>
                      <span className="font-medium capitalize text-green-600">{order.status}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Total</span>
                      <span className="font-bold text-primary">₱{order.total.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Items</span>
                      <span className="font-medium">{order.items.length} item(s)</span>
                    </div>
                  </div>
                </div>
              ) : error ? (
                <p className="text-muted-foreground">{error}</p>
              ) : (
                <p className="text-muted-foreground">
                  Your payment has been processed. Thank you for your purchase!
                </p>
              )}

              <div className="flex flex-col sm:flex-row gap-3 justify-center pt-4">
                <Link
                  to="/dashboard"
                  className="inline-flex items-center justify-center gap-2 h-11 px-6 rounded-full bg-primary text-primary-foreground font-semibold hover:brightness-95 transition-all"
                >
                  <Package className="w-4 h-4" />
                  View My Orders
                </Link>
                <Link
                  to="/"
                  className="inline-flex items-center justify-center gap-2 h-11 px-6 rounded-full border border-border text-foreground font-semibold hover:bg-muted transition-all"
                >
                  Continue Shopping
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default PaymentSuccess;
