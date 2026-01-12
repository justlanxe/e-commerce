import React, { useState } from "react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { ArrowLeft, HelpCircle, ChevronDown } from "lucide-react";
import { Link } from "react-router-dom";

const FAQ: React.FC = () => {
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
        "Yes! You can customize most of our products including tote bags, mugs, and shirts. Use our design editor to create your unique design or upload your own artwork.",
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
        <div className="max-w-3xl mx-auto px-4 md:px-10 py-8 md:py-16">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-muted-foreground hover:text-primary transition-colors mb-8"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Home
          </Link>

          <div className="mb-12">
            <h1 className="text-3xl md:text-4xl font-bold text-foreground mb-4 flex items-center gap-3">
              <HelpCircle className="h-8 w-8 text-primary" />
              Frequently Asked Questions
            </h1>
            <p className="text-muted-foreground text-lg">
              Find answers to common questions about our products and services.
            </p>
          </div>

          <div className="space-y-4">
            {faqs.map((faq) => (
              <button
                key={faq.id}
                onClick={() => toggleExpanded(faq.id)}
                className="w-full text-left bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-6 hover:border-primary hover:shadow-lg transition-all"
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
          <section className="mt-16 bg-primary/10 border border-primary/20 rounded-2xl p-8 text-center">
            <h2 className="text-2xl font-bold text-foreground mb-3">
              Still have questions?
            </h2>
            <p className="text-muted-foreground mb-6">
              Can't find the answer you're looking for? Our support team is here
              to help.
            </p>
            <Link
              to="/contact"
              className="inline-flex h-12 px-8 items-center justify-center rounded-full bg-primary text-primary-foreground text-base font-bold hover:brightness-95 hover:scale-105 transition-all"
            >
              Contact Us
            </Link>
          </section>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default FAQ;
