import React from "react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { usePageTitle } from "../hooks/usePageTitle";
import { ArrowLeft, RotateCcw, Clock, Package } from "lucide-react";
import { Link } from "react-router-dom";

const Returns: React.FC = () => {
  usePageTitle("Returns & Exchanges");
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
                <RotateCcw className="w-6 h-6 text-primary" />
              </div>
              <div>
                <h1 className="text-2xl md:text-3xl font-bold text-foreground">
                  Returns & Exchanges
                </h1>
                <p className="text-muted-foreground mt-1">
                  Hassle-free returns within 30 days of purchase
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="max-w-4xl mx-auto px-4 md:px-10 py-8 md:py-12">
          <div className="space-y-8">
            {/* Return Policy */}
            <section className="space-y-4 bg-card border border-border rounded-2xl p-6">
              <h2 className="text-2xl font-bold text-foreground flex items-center gap-3">
                <RotateCcw className="h-6 w-6 text-primary" />
                Our Return Policy
              </h2>
              <p className="text-muted-foreground">
                We want you to love your purchase! If you're not completely
                satisfied, we offer a 30-day return window for most items.
              </p>
            </section>

            {/* How to Return */}
            <section className="space-y-6">
              <h2 className="text-2xl font-bold text-foreground">
                How to Return Your Item
              </h2>
              <div className="space-y-4">
                {[
                  {
                    step: 1,
                    title: "Start a Return",
                    description: "Log into your account and initiate a return",
                  },
                  {
                    step: 2,
                    title: "Package Your Item",
                    description:
                      "Pack the item securely in its original packaging",
                  },
                  {
                    step: 3,
                    title: "Ship It Back",
                    description:
                      "Use the prepaid shipping label provided or arrange your own",
                  },
                  {
                    step: 4,
                    title: "Get Your Refund",
                    description:
                      "Once received and inspected, we'll process your refund",
                  },
                ].map((item) => (
                  <div
                    key={item.step}
                    className="flex gap-4 bg-card border border-border rounded-2xl p-6"
                  >
                    <div className="flex-shrink-0">
                      <div className="flex items-center justify-center h-10 w-10 rounded-full bg-primary/10">
                        <span className="text-primary font-bold">
                          {item.step}
                        </span>
                      </div>
                    </div>
                    <div>
                      <h3 className="font-semibold text-foreground mb-1">
                        {item.title}
                      </h3>
                      <p className="text-muted-foreground text-sm">
                        {item.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Return Timeline */}
            <section className="space-y-4 bg-card border border-border rounded-2xl p-6">
              <h2 className="text-2xl font-bold text-foreground flex items-center gap-3">
                <Clock className="h-6 w-6 text-primary" />
                Return Timeline
              </h2>
              <div className="space-y-3 text-muted-foreground">
                <p>
                  <strong className="text-foreground">Return Window:</strong> 30
                  days from purchase
                </p>
                <p>
                  <strong className="text-foreground">Processing:</strong> 5-10
                  business days after we receive your return
                </p>
                <p>
                  <strong className="text-foreground">Refund:</strong> Credited
                  to your original payment method
                </p>
              </div>
            </section>

            {/* Conditions */}
            <section className="space-y-4 bg-card border border-border rounded-2xl p-6">
              <h2 className="text-2xl font-bold text-foreground flex items-center gap-3">
                <Package className="h-6 w-6 text-primary" />
                Return Conditions
              </h2>
              <ul className="space-y-2 text-muted-foreground list-disc list-inside">
                <li>Item must be unused and in original condition</li>
                <li>Original packaging and tags must be included</li>
                <li>Personalized or custom items cannot be returned</li>
                <li>Return shipping may apply to some items</li>
                <li>Items damaged by customer will not be refunded</li>
              </ul>
            </section>

            {/* Need Help */}
            <section className="space-y-4 bg-primary/10 border border-primary/20 rounded-2xl p-6">
              <h2 className="text-2xl font-bold text-foreground">Need Help?</h2>
              <p className="text-muted-foreground mb-4">
                Can't find what you're looking for? Contact our support team and
                we'll help you out.
              </p>
              <Link
                to="/contact"
                className="inline-flex h-12 px-8 items-center justify-center rounded-full bg-primary text-primary-foreground text-base font-bold hover:brightness-95 hover:scale-105 transition-all"
              >
                Contact Support
              </Link>
            </section>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default Returns;
