import React from "react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { usePageTitle } from "../hooks/usePageTitle";
import { ArrowLeft, FileText } from "lucide-react";
import { Link } from "react-router-dom";

const TermsOfService: React.FC = () => {
  usePageTitle("Terms of Service");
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
                <FileText className="w-6 h-6 text-primary" />
              </div>
              <div>
                <h1 className="text-2xl md:text-3xl font-bold text-foreground">
                  Terms of Service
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
                title: "1. Agreement to Terms",
                content:
                  "By accessing and using the KST Merchandising website and services, you accept and agree to be bound by these Terms and Conditions. If you do not agree to abide by the above, please do not use this service.",
              },
              {
                title: "2. Use License",
                content:
                  'Permission is granted to temporarily download one copy of the materials (information or software) on KST Merchandising\'s website for personal, non-commercial transitory viewing only. This is the grant of a license, not a transfer of title, and under this license you may not: modify or copy the materials; use the materials for any commercial purpose or for any public display; attempt to decompile or reverse engineer any software contained on the website; remove any copyright or other proprietary notations from the materials; transfer the materials to another person or "mirror" the materials on any other server.',
              },
              {
                title: "3. Disclaimer",
                content:
                  "The materials on KST Merchandising's website are provided on an 'as is' basis. KST Merchandising makes no warranties, expressed or implied, and hereby disclaims and negates all other warranties including, without limitation, implied warranties or conditions of merchantability, fitness for a particular purpose, or non-infringement of intellectual property or other violation of rights.",
              },
              {
                title: "4. Limitations",
                content:
                  "In no event shall KST Merchandising or its suppliers be liable for any damages (including, without limitation, damages for loss of data or profit, or due to business interruption) arising out of the use or inability to use the materials on KST Merchandising's website.",
              },
              {
                title: "5. Accuracy of Materials",
                content:
                  "The materials appearing on KST Merchandising's website could include technical, typographical, or photographic errors. KST Merchandising does not warrant that any of the materials on the website are accurate, complete, or current. We may make changes to the materials contained on the website at any time without notice.",
              },
              {
                title: "6. Links",
                content:
                  "KST Merchandising has not reviewed all of the sites linked to its website and is not responsible for the contents of any such linked site. The inclusion of any link does not imply endorsement by KST Merchandising of the site. Use of any such linked website is at the user's own risk.",
              },
              {
                title: "7. Modifications",
                content:
                  "KST Merchandising may revise these terms of service for the website at any time without notice. By using this website, you are agreeing to be bound by the then current version of these terms of service.",
              },
              {
                title: "8. Governing Law",
                content:
                  "These terms and conditions are governed by and construed in accordance with the laws of the United States and you irrevocably submit to the exclusive jurisdiction of the courts in that location.",
              },
              {
                title: "9. User Responsibilities",
                content:
                  "You are responsible for maintaining the confidentiality of your account information and password and for restricting access to your computer. You agree to accept responsibility for all activities that occur under your account or password. You agree to notify us immediately of any unauthorized use of your account.",
              },
              {
                title: "10. Contact Information",
                content:
                  "If you have any questions about these Terms of Service, please contact us at legal@kstmerchandising.com or call +1 (555) 123-4567.",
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
              By using this website, you agree to comply with these Terms of
              Service and all applicable laws and regulations.
            </p>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default TermsOfService;
