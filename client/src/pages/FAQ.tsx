import React, { useState } from "react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { usePageTitle } from "../hooks/usePageTitle";
import { ArrowLeft, HelpCircle, ChevronDown } from "lucide-react";
import { Link } from "react-router-dom";

const FAQ: React.FC = () => {
  usePageTitle("FAQ");
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const faqs = [
    {
      id: 1,
      question: "How long does it take to receive my order?",
      answer:
        "Standard shipping takes 5-7 business days, express shipping takes 2-3 business days, and overnight shipping arrives the next business day. Processing time is 1-2 business days before shipment.",
    },
    {
      id: 2,
      question: "Can I customize any product?",
      answer:
        "Yes! You can customize most of our products including chopping boards, kitchen knives, can openers, and cheese tags. Use our design editor to create your unique design or upload your own artwork.",
    },
    {
      id: 3,
      question: "What's your return policy?",
      answer:
        "We offer a 30-day return policy for unused items in original condition. Personalized or custom items cannot be returned. Please contact us for more details.",
    },
    {
      id: 4,
      question: "Do you ship internationally?",
      answer:
        "We ship to select countries. International orders may take 2-4 weeks depending on the destination. Customs duties and taxes may apply. Contact us for rates.",
    },
    {
      id: 5,
      question: "How do I track my order?",
      answer:
        "Once your order ships, you'll receive a tracking number via email. You can use this to track your package on the carrier's website.",
    },
    {
      id: 6,
      question: "Can I change my order after placing it?",
      answer:
        "We try to process orders as quickly as possible. If you need to make changes, contact us immediately. Changes may not be possible if the order has already shipped.",
    },
    {
      id: 7,
      question: "What payment methods do you accept?",
      answer:
        "We accept all major credit cards (Visa, Mastercard, American Express), PayPal, and Apple Pay. All transactions are secure and encrypted.",
    },
    {
      id: 8,
      question: "Is there a discount for bulk orders?",
      answer:
        "Yes! For bulk orders, please contact our support team to discuss pricing options and availability.",
    },
  ];

  const toggleExpanded = (id: number) => {
    setExpandedId(expandedId === id ? null : id);
  };

  return (
    <div className="relative flex min-h-screen flex-col">
      <Header />

      <main className="flex-1 bg-background">
        {/* Hero */}
        <section className="relative bg-gradient-to-br from-primary/5 via-background to-background border-b border-border overflow-hidden">
          <div className="absolute inset-0 pointer-events-none">
            <div className="absolute top-0 right-0 w-96 h-96 bg-primary/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/3"></div>
          </div>
          <div className="max-w-3xl mx-auto px-4 md:px-10 py-10 md:py-16 relative z-10">
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-muted-foreground hover:text-primary transition-colors mb-6"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Home
            </Link>
            <div className="flex items-center gap-3 mb-3">
              <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
                <HelpCircle className="h-5 w-5 text-primary" />
              </div>
              <h1 className="text-3xl md:text-4xl font-bold text-foreground">
                Frequently Asked Questions
              </h1>
            </div>
            <p className="text-muted-foreground text-base md:text-lg">
              Find answers to common questions about our products and services.
            </p>
          </div>
        </section>

        <div className="max-w-3xl mx-auto px-4 md:px-10 py-10 md:py-16">
          <div className="space-y-3">
            {faqs.map((faq) => (
              <button
                key={faq.id}
                onClick={() => toggleExpanded(faq.id)}
                className={`w-full text-left bg-card border rounded-2xl p-5 md:p-6 transition-all duration-300 ${
                  expandedId === faq.id
                    ? "border-primary/40 shadow-md"
                    : "border-border hover:border-primary/30 hover:shadow-sm"
                }`}
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-semibold text-foreground pr-4">
                    {faq.question}
                  </h3>
                  <ChevronDown
                    className={`h-5 w-5 text-primary flex-shrink-0 transition-transform duration-300 ${
                      expandedId === faq.id ? "rotate-180" : ""
                    }`}
                  />
                </div>

                {expandedId === faq.id && (
                  <p className="text-muted-foreground mt-4 leading-relaxed animate-slideInUp">
                    {faq.answer}
                  </p>
                )}
              </button>
            ))}
          </div>

          {/* Still Have Questions */}
          <section className="mt-14 relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-8 md:p-10 text-center">
            <div className="absolute inset-0 pointer-events-none">
              <div className="absolute -top-12 -left-12 w-48 h-48 bg-primary/15 rounded-full blur-2xl"></div>
              <div className="absolute -bottom-12 -right-12 w-56 h-56 bg-blue-500/10 rounded-full blur-2xl"></div>
            </div>
            <div className="relative z-10">
              <h2 className="text-2xl font-bold text-white mb-3">
                Still have questions?
              </h2>
              <p className="text-slate-300 mb-6 max-w-md mx-auto">
                Can't find the answer you're looking for? Our support team is
                here to help.
              </p>
              <Link
                to="/contact"
                className="inline-flex h-12 px-8 items-center justify-center rounded-full bg-primary text-primary-foreground text-base font-bold hover:opacity-90 hover:shadow-lg hover:shadow-primary/40 hover:scale-105 transition-all duration-300"
              >
                Contact Us
              </Link>
            </div>
          </section>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default FAQ;
