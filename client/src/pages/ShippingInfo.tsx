import React from "react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { usePageTitle } from "../hooks/usePageTitle";
import { ArrowLeft, Truck, Clock, RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";

const ShippingInfo: React.FC = () => {
  usePageTitle("Shipping Info");
  return (
    <div className="relative flex min-h-screen flex-col">
      <Header />

      <main className="flex-1 bg-background">
        {/* Hero Section */}
        <div className="bg-gradient-to-br from-primary/10 via-background to-background border-b border-border">
          <div className="max-w-4xl mx-auto px-4 md:px-10 py-8 md:py-12">
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-muted-foreground hover:text-primary transition-colors mb-6"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Home
            </Link>

            <div className="flex items-center gap-4">
              <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center">
                <Truck className="w-6 h-6 text-primary" />
              </div>
              <div>
                <h1 className="text-2xl md:text-3xl font-bold text-foreground">
                  Shipping Information
                </h1>
                <p className="text-muted-foreground mt-1">
                  Everything you need to know about our delivery options
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="max-w-4xl mx-auto px-4 md:px-10 py-8 md:py-12">
          <div className="space-y-8">
            {/* Shipping Methods */}
            <section className="space-y-6">
              <h2 className="text-2xl font-bold text-foreground">
                Shipping Methods
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {[
                  {
                    icon: Truck,
                    title: "Standard Shipping",
                    time: "5-7 Business Days",
                    price: "₱299",
                  },
                  {
                    icon: Clock,
                    title: "Express Shipping",
                    time: "2-3 Business Days",
                    price: "₱649",
                  },
                  {
                    icon: RefreshCw,
                    title: "Overnight Shipping",
                    time: "Next Business Day",
                    price: "₱1,249",
                  },
                ].map((method, idx) => {
                  const Icon = method.icon;
                  return (
                    <div
                      key={idx}
                      className="bg-card border border-border rounded-2xl p-6 text-center hover:border-primary hover:shadow-lg transition-all"
                    >
                      <div className="flex justify-center mb-4">
                        <div className="flex items-center justify-center h-12 w-12 rounded-full bg-primary/10">
                          <Icon className="h-6 w-6 text-primary" />
                        </div>
                      </div>
                      <h3 className="font-semibold text-foreground mb-2">
                        {method.title}
                      </h3>
                      <p className="text-sm text-muted-foreground mb-2">
                        {method.time}
                      </p>
                      <p className="text-lg font-bold text-primary">
                        {method.price}
                      </p>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Shipping Details */}
            <section className="space-y-4 bg-card border border-border rounded-2xl p-6">
              <h2 className="text-2xl font-bold text-foreground">
                Shipping Details
              </h2>
              <div className="space-y-4 text-muted-foreground">
                <p>
                  <strong className="text-foreground">Free Shipping:</strong> On
                  orders over ₱2,500
                </p>
                <p>
                  <strong className="text-foreground">Processing Time:</strong>{" "}
                  1-2 business days
                </p>
                <p>
                  <strong className="text-foreground">Tracking:</strong> You'll
                  receive a tracking number via email
                </p>
                <p>
                  <strong className="text-foreground">Holidays:</strong> Orders
                  may take longer during holidays
                </p>
              </div>
            </section>

            {/* International Shipping */}
            <section className="space-y-4 bg-card border border-border rounded-2xl p-6">
              <h2 className="text-2xl font-bold text-foreground">
                International Shipping
              </h2>
              <p className="text-muted-foreground">
                We currently ship to select countries. International orders may
                take 2-4 weeks depending on the destination. Customs duties and
                taxes may apply.
              </p>
              <p className="text-muted-foreground">
                Contact us for international shipping rates and availability.
              </p>
            </section>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default ShippingInfo;
