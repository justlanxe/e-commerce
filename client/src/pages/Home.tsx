import React, { useEffect } from "react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { Link } from "react-router-dom";
import { useCart } from "../context/CartContext";
import { useToast } from "../context/ToastContext";

const Home: React.FC = () => {
  const { addToCart } = useCart();
  const { addToast } = useToast();

  // Scroll to top on page load
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const handleAddToCart = (e: React.MouseEvent, productId: number) => {
    e.preventDefault();
    e.stopPropagation();

    addToCart({
      id: String(productId),
      name: `Custom Product ${productId}`,
      price: 29.99 + productId * 5,
      quantity: 1,
      image: "",
    });

    addToast("Added to cart!", "success");
  };

  return (
    <div className="relative flex min-h-screen flex-col">
      <Header />

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-br from-primary/10 via-background to-background">
        <div className="max-w-7xl mx-auto px-4 md:px-10 py-20 md:py-32">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <div className="space-y-6 animate-slideInLeft">
              <h1 className="text-5xl md:text-7xl font-bold tracking-tight text-foreground">
                Make It <span className="text-primary">Yours</span>
              </h1>
              <p className="text-xl text-muted-foreground max-w-lg">
                Design personalized products that express your unique style.
                From tote bags to mugs, create something special today.
              </p>
              <div className="flex flex-wrap gap-4">
                <Link
                  to="/design"
                  className="h-12 px-8 flex items-center justify-center rounded-full bg-primary text-primary-foreground text-base font-bold hover:brightness-95 hover:scale-105 transition-all duration-300"
                >
                  Start Designing
                </Link>
                <Link
                  to="/category/all"
                  className="h-12 px-8 flex items-center justify-center rounded-full bg-card border border-gray-200 dark:border-gray-800 text-foreground hover:border-primary hover:scale-105 transition-all duration-300"
                >
                  Browse Products
                </Link>
              </div>
            </div>
            <div className="relative h-96 lg:h-[500px] rounded-2xl bg-gradient-to-br from-primary/20 to-transparent animate-slideInRight"></div>
          </div>
        </div>
      </section>

      {/* Featured Categories */}
      <section className="max-w-7xl mx-auto px-4 md:px-10 py-16 md:py-24">
        <h2 className="text-3xl md:text-4xl font-bold mb-12 text-foreground">
          Shop by Category
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              name: "Tote Bags",
              slug: "tote-bags",
              desc: "Carry your style everywhere",
            },
            {
              name: "Mugs",
              slug: "mugs",
              desc: "Start your day with personality",
            },
            {
              name: "Shirts",
              slug: "shirts",
              desc: "Wear what makes you unique",
            },
          ].map((category, idx) => (
            <Link
              key={category.slug}
              to={`/category/${category.slug}`}
              className="group relative overflow-hidden rounded-2xl bg-card border border-gray-200 dark:border-gray-800 hover:border-primary transition-all p-8 h-64 flex flex-col justify-end hover:shadow-lg hover:scale-105 transform duration-300"
              style={{
                animation: `slideInUp 0.6s ease-out ${idx * 0.1}s backwards`,
              }}
            >
              <div className="absolute inset-0 bg-gradient-to-br from-primary/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
              <h3 className="text-2xl font-bold mb-2 relative z-10 text-foreground">
                {category.name}
              </h3>
              <p className="text-muted-foreground relative z-10">
                {category.desc}
              </p>
            </Link>
          ))}
        </div>
      </section>

      {/* Featured Products */}
      <section className="max-w-7xl mx-auto px-4 md:px-10 py-16 md:py-24">
        <div className="flex items-center justify-between mb-12">
          <h2 className="text-3xl md:text-4xl font-bold text-foreground">
            Trending Now
          </h2>
          <Link
            to="/category/all"
            className="text-primary font-semibold hover:underline"
          >
            View All
          </Link>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {[1, 2, 3, 4].map((i) => (
            <Link
              key={i}
              to={`/product/${i}`}
              className="group bg-card rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-800 hover:border-primary hover:shadow-lg hover:scale-105 transform transition-all duration-300"
              style={{
                animation: `slideInUp 0.6s ease-out ${
                  0.4 + i * 0.1
                }s backwards`,
              }}
            >
              <div className="aspect-square bg-gradient-to-br from-primary/20 to-transparent group-hover:from-primary/30 transition-all duration-300"></div>
              <div className="p-4">
                <h3 className="font-semibold mb-1 text-foreground group-hover:text-primary transition-colors duration-300">
                  Custom Product {i}
                </h3>
                <p className="text-sm text-muted-foreground mb-2">
                  Personalized design
                </p>
                <div className="flex items-center justify-between">
                  <p className="text-lg font-bold text-foreground">
                    ${29.99 + i * 5}
                  </p>
                  <button
                    onClick={(e) => handleAddToCart(e, i)}
                    className="size-8 flex items-center justify-center rounded-full bg-primary/10 hover:bg-primary hover:text-primary-foreground hover:scale-110 transition-all duration-300"
                  >
                    <svg
                      className="size-4"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M12 4v16m8-8H4"
                      />
                    </svg>
                  </button>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <Footer />
    </div>
  );
};

export default Home;
