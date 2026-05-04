import React from "react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { usePageTitle } from "../hooks/usePageTitle";
import { ArrowLeft, Lock } from "lucide-react";
import { Link } from "react-router-dom";

const PrivacyPolicy: React.FC = () => {
  usePageTitle("Privacy Policy");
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
                <Lock className="w-6 h-6 text-primary" />
              </div>
              <div>
                <h1 className="text-2xl md:text-3xl font-bold text-foreground">
                  Privacy Policy
                </h1>
                <p className="text-muted-foreground mt-1">
                  Last updated: January 6, 2026
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="max-w-4xl mx-auto px-4 md:px-10 py-8 md:py-12">
          <div className="space-y-8">
            {[
              {
                title: "1. Introduction",
                content:
                  "KST Merchandising is committed to protecting your privacy. This Privacy Policy explains how we collect, use, disclose, and safeguard your information when you visit our website and use our services.",
              },
              {
                title: "2. Information We Collect",
                content:
                  "We collect information you provide directly, such as when you create an account, make a purchase, or contact us. This may include your name, email address, shipping address, phone number, and payment information. We also automatically collect certain information about your device and how you interact with our website.",
              },
              {
                title: "3. How We Use Your Information",
                content:
                  "We use your information to process orders, provide customer service, send marketing communications (with your consent), improve our website, prevent fraudulent activity, and comply with legal obligations.",
              },
              {
                title: "4. Information Sharing",
                content:
                  "We do not sell, trade, or rent your personal information to third parties. We may share information with service providers who assist us in operating our website and conducting our business, subject to confidentiality agreements.",
              },
              {
                title: "5. Security",
                content:
                  "We implement appropriate technical and organizational measures to protect your personal information against unauthorized access, alteration, disclosure, or destruction. However, no method of transmission over the internet is 100% secure.",
              },
              {
                title: "6. Cookies",
                content:
                  "Our website uses cookies to enhance your experience. You can control cookie settings in your browser preferences. Some functionality may be limited if cookies are disabled.",
              },
              {
                title: "7. Your Rights",
                content:
                  "You have the right to access, correct, or delete your personal information. You can manage your account settings or contact us to exercise these rights.",
              },
              {
                title: "8. Contact Us",
                content:
                  "If you have questions about this Privacy Policy or our privacy practices, please contact us at privacy@kstmerchandising.com or call +1 (555) 123-4567.",
              },
            ].map((section, idx) => (
              <section
                key={idx}
                className="bg-card border border-border rounded-2xl p-6"
              >
                <h2 className="text-xl font-bold text-foreground mb-3">
                  {section.title}
                </h2>
                <p className="text-muted-foreground leading-relaxed">
                  {section.content}
                </p>
              </section>
            ))}
          </div>

          <div className="mt-12 bg-primary/10 border border-primary/20 rounded-2xl p-6 text-center">
            <p className="text-muted-foreground">
              By using our website, you agree to this Privacy Policy. If you do
              not agree with our policies, please do not use our services.
            </p>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default PrivacyPolicy;
