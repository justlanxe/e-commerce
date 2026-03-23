import React, { useState, useEffect } from "react";
import { ArrowUp } from "lucide-react";

const ScrollToTopButton: React.FC = () => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setVisible(window.scrollY > 300);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (!visible) return null;

  return (
    <button
        onClick={scrollToTop}
        className="fixed bottom-[140px] md:bottom-8 right-8 w-12 h-12 bg-primary text-primary-foreground rounded-full shadow-lg flex items-center justify-center 
                    hover:bg-primary/90 hover:scale-110 hover:rotate-12 hover:shadow-xl transition-transform transition-colors duration-300 z-40"
        aria-label="Scroll to top"
        style={{ 
          pointerEvents: 'auto',
          transform: visible ? 'translateY(0) scale(1)' : 'translateY(20px) scale(0.95)',
          transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)'
        }}
    >
        <ArrowUp className="w-6 h-6" />
    </button>
  );
};

export default ScrollToTopButton;