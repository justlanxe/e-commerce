import React from "react";
import { Link } from "react-router-dom";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { usePageTitle } from "../hooks/usePageTitle";
import { Home, ArrowLeft, Search } from "lucide-react";

const NotFound: React.FC = () => {
  usePageTitle("Page Not Found");
  return (
    <div className="relative flex min-h-screen flex-col">
      <Header />

      <main id="main-content" className="flex-1 bg-background flex items-center justify-center">
        <div className="max-w-lg mx-auto px-4 py-20 text-center animate-fadeIn">
          {/* Large 404 */}
          <div className="relative mb-8">
            <h1 className="text-[8rem] md:text-[10rem] font-black text-primary/10 leading-none select-none">
              404
            </h1>
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center">
                <Search className="w-10 h-10 text-primary" />
              </div>
            </div>
          </div>

          <h2 className="text-2xl md:text-3xl font-bold text-foreground mb-3">
            Page Not Found
          </h2>
          <p className="text-muted-foreground mb-8 max-w-md mx-auto leading-relaxed">
            Sorry, the page you're looking for doesn't exist or has been moved.
            Let's get you back on track.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/"
              className="h-12 px-8 flex items-center justify-center gap-2 rounded-full bg-primary text-primary-foreground text-base font-bold hover:brightness-95 hover:scale-105 transition-all duration-300"
            >
              <Home className="w-4 h-4" />
              Go Home
            </Link>
            <button
              onClick={() => window.history.back()}
              className="h-12 px-8 flex items-center justify-center gap-2 rounded-full border-2 border-border text-foreground font-semibold hover:border-primary hover:bg-primary/5 transition-all duration-300"
            >
              <ArrowLeft className="w-4 h-4" />
              Go Back
            </button>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default NotFound;
