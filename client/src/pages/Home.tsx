import React, { useEffect, useState } from "react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { Link } from "react-router-dom";
import { useCart } from "../context/CartContext";
import { useToast } from "../context/ToastContext";
import { apiService } from "../services/api";
import type { Product } from "../services/api";

const Home: React.FC = () => {
  const { addToCart } = useCart();
  const { addToast } = useToast();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentSlide, setCurrentSlide] = useState(0);

  // Hero carousel items
  const carouselItems = [
    {
      title: "Custom Tote Bags",
      image:
        "https://images.unsplash.com/photo-1591561954557-26941169b49e?w=800&h=800&fit=crop",
      color: "from-blue-500/20 to-purple-500/20",
    },
    {
      title: "Personalized Mugs",
      image:
        "https://images.unsplash.com/photo-1572119865084-43c285814d63?w=800&h=800&fit=crop",
      color: "from-pink-500/20 to-orange-500/20",
    },
    {
      title: "Custom T-Shirts",
      image:
        "https://images.unsplash.com/photo-1583743814966-8936f5b7be1a?w=800&h=800&fit=crop",
      color: "from-green-500/20 to-teal-500/20",
    },
    {
      title: "Phone Cases",
      image:
        "https://images.unsplash.com/photo-1601784551446-20c9e07cdbdb?w=800&h=800&fit=crop",
      color: "from-purple-500/20 to-pink-500/20",
    },
  ];

  // Scroll to top on page load
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  // Auto-advance carousel
  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % carouselItems.length);
    }, 4000);
    return () => clearInterval(interval);
  }, [carouselItems.length]);

  // Fetch featured products
  useEffect(() => {
    const fetchProducts = async () => {
      try {
        setLoading(true);
        const data = await apiService.getProducts({ page_size: 4 });
        setProducts(data);
      } catch (error) {
        console.error("Error fetching products:", error);
        addToast("Failed to load products", "error");
      } finally {
        setLoading(false);
      }
    };

    fetchProducts();
  }, [addToast]);

  const handleAddToCart = async (e: React.MouseEvent, product: Product) => {
    e.preventDefault();
    e.stopPropagation();

    try {
      await addToCart({
        id: product.id,
        productId: parseInt(product.id),
        name: product.name,
        price: product.price,
        quantity: product.minimumQuantity || 1,
        image: product.image,
      });
      addToast("Added to cart!", "success");
    } catch (error) {
      addToast("Failed to add to cart", "error");
    }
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
            <div className="relative h-96 lg:h-[500px] rounded-2xl overflow-hidden animate-slideInRight">
              {/* Carousel slides */}
              <div
                className="flex h-full transition-transform duration-700 ease-in-out"
                style={{ transform: `translateX(-${currentSlide * 100}%)` }}
              >
                {carouselItems.map((item, index) => (
                  <div
                    key={index}
                    className="min-w-full h-full relative flex-shrink-0"
                  >
                    <div
                      className={`absolute inset-0 bg-gradient-to-br ${item.color}`}
                    />
                    <img
                      src={item.image}
                      alt={item.title}
                      className="w-full h-full object-cover mix-blend-overlay"
                    />
                  </div>
                ))}
              </div>

              {/* Carousel indicators */}
              <div className="absolute bottom-20 left-1/2 -translate-x-1/2 flex gap-2 z-10">
                {carouselItems.map((_, index) => (
                  <button
                    key={index}
                    onClick={() => setCurrentSlide(index)}
                    className={`h-2 rounded-full transition-all duration-300 ${
                      index === currentSlide
                        ? "w-8 bg-primary"
                        : "w-2 bg-muted-foreground/30 hover:bg-muted-foreground/50"
                    }`}
                    aria-label={`Go to slide ${index + 1}`}
                  />
                ))}
              </div>

              {/* Navigation arrows */}
              <button
                onClick={() =>
                  setCurrentSlide(
                    (prev) =>
                      (prev - 1 + carouselItems.length) % carouselItems.length,
                  )
                }
                className="absolute left-4 top-1/2 -translate-y-1/2 size-10 rounded-full bg-background/80 backdrop-blur-sm border border-border flex items-center justify-center hover:bg-background hover:scale-110 transition-all duration-300 z-10"
                aria-label="Previous slide"
              >
                <svg
                  className="size-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M15 19l-7-7 7-7"
                  />
                </svg>
              </button>
              <button
                onClick={() =>
                  setCurrentSlide((prev) => (prev + 1) % carouselItems.length)
                }
                className="absolute right-4 top-1/2 -translate-y-1/2 size-10 rounded-full bg-background/80 backdrop-blur-sm border border-border flex items-center justify-center hover:bg-background hover:scale-110 transition-all duration-300 z-10"
                aria-label="Next slide"
              >
                <svg
                  className="size-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 5l7 7-7 7"
                  />
                </svg>
              </button>
            </div>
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

      {/* Testimonials Section */}
      <section className="max-w-7xl mx-auto px-4 md:px-10 py-16 md:py-24">
        <div className="text-center mb-12">
          <h2 className="text-3xl md:text-4xl font-bold mb-4 text-foreground">
            What Our Customers Say
          </h2>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            Join thousands of happy customers who've brought their ideas to life
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              name: "Sarah Mitchell",
              role: "Small Business Owner",
              rating: 5,
              text: "The quality exceeded my expectations! My custom tote bags are perfect for my store. The design process was so easy and intuitive.",
              avatar:
                "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100&h=100&fit=crop",
            },
            {
              name: "James Chen",
              role: "Content Creator",
              rating: 5,
              text: "I've ordered multiple times and every product is consistently amazing. The mugs are high-quality and the prints are vibrant and long-lasting.",
              avatar:
                "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&h=100&fit=crop",
            },
            {
              name: "Maria Rodriguez",
              role: "Event Coordinator",
              rating: 5,
              text: "Perfect for our company events! Fast shipping, excellent customer service, and the customization options are endless. Highly recommend!",
              avatar:
                "https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=100&h=100&fit=crop",
            },
          ].map((testimonial, idx) => (
            <div
              key={idx}
              className="group relative rounded-2xl bg-card border border-gray-200 dark:border-gray-800 p-6 hover:shadow-xl hover:scale-105 transition-all duration-300"
              style={{
                animation: `slideInUp 0.6s ease-out ${0.2 + idx * 0.1}s backwards`,
              }}
            >
              <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 rounded-2xl"></div>

              {/* Rating stars */}
              <div className="flex gap-1 mb-4 relative z-10">
                {[...Array(testimonial.rating)].map((_, i) => (
                  <svg
                    key={i}
                    className="w-5 h-5 fill-primary text-primary"
                    viewBox="0 0 20 20"
                  >
                    <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                  </svg>
                ))}
              </div>

              {/* Testimonial text */}
              <p className="text-foreground mb-6 leading-relaxed relative z-10">
                "{testimonial.text}"
              </p>

              {/* Author info */}
              <div className="flex items-center gap-3 relative z-10">
                <img
                  src={testimonial.avatar}
                  alt={testimonial.name}
                  className="w-12 h-12 rounded-full object-cover border-2 border-primary/20"
                />
                <div>
                  <p className="font-semibold text-foreground">
                    {testimonial.name}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {testimonial.role}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Trust indicators */}
        <div className="mt-12 flex flex-wrap items-center justify-center gap-8 text-center">
          <div className="flex items-center gap-2">
            <div className="flex items-center justify-center w-10 h-10 rounded-full bg-primary/10">
              <svg
                className="w-5 h-5 text-primary"
                fill="currentColor"
                viewBox="0 0 20 20"
              >
                <path
                  fillRule="evenodd"
                  d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                  clipRule="evenodd"
                />
              </svg>
            </div>
            <div className="text-left">
              <p className="text-2xl font-bold text-foreground">50K+</p>
              <p className="text-sm text-muted-foreground">Happy Customers</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center justify-center w-10 h-10 rounded-full bg-primary/10">
              <svg
                className="w-5 h-5 text-primary"
                fill="currentColor"
                viewBox="0 0 20 20"
              >
                <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
              </svg>
            </div>
            <div className="text-left">
              <p className="text-2xl font-bold text-foreground">4.9/5</p>
              <p className="text-sm text-muted-foreground">Average Rating</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center justify-center w-10 h-10 rounded-full bg-primary/10">
              <svg
                className="w-5 h-5 text-primary"
                fill="currentColor"
                viewBox="0 0 20 20"
              >
                <path
                  fillRule="evenodd"
                  d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z"
                  clipRule="evenodd"
                />
              </svg>
            </div>
            <div className="text-left">
              <p className="text-2xl font-bold text-foreground">100K+</p>
              <p className="text-sm text-muted-foreground">Products Created</p>
            </div>
          </div>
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
          {loading ? (
            // Loading skeletons
            [1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="bg-card rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-800 animate-pulse"
              >
                <div className="aspect-square bg-gray-200 dark:bg-gray-700"></div>
                <div className="p-4 space-y-3">
                  <div className="h-5 bg-gray-200 dark:bg-gray-700 rounded"></div>
                  <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-2/3"></div>
                  <div className="h-6 bg-gray-200 dark:bg-gray-700 rounded w-1/3"></div>
                </div>
              </div>
            ))
          ) : products.length > 0 ? (
            products.slice(0, 4).map((product, idx) => (
              <Link
                key={product.id}
                to={`/product/${product.id}`}
                className="group bg-card rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-800 hover:border-primary hover:shadow-lg hover:scale-105 transform transition-all duration-300"
                style={{
                  animation: `slideInUp 0.6s ease-out ${
                    0.4 + idx * 0.1
                  }s backwards`,
                }}
              >
                <div className="aspect-square bg-gradient-to-br from-primary/20 to-transparent group-hover:from-primary/30 transition-all duration-300 relative">
                  {product.image ? (
                    <img
                      src={product.image}
                      alt={product.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className="text-4xl font-black text-primary/30">
                        {product.name.charAt(0)}
                      </span>
                    </div>
                  )}

                  {/* Out of Stock Indicator */}
                  {!product.inStock && (
                    <div className="absolute bottom-2 left-0 right-0 text-center text-red-500 text-sm font-bold tracking-wide drop-shadow-[0_0_10px_rgba(239,68,68,0.9)] z-10">
                      Out of Stock
                    </div>
                  )}
                </div>
                <div className="p-4">
                  <h3 className="font-semibold mb-1 text-foreground group-hover:text-primary transition-colors duration-300 line-clamp-1">
                    {product.name}
                  </h3>
                  <p className="text-sm text-muted-foreground mb-2 line-clamp-1">
                    {product.description}
                  </p>
                  <div className="flex items-center justify-between">
                    <p className="text-lg font-bold text-foreground">
                      ₱{(product.price * 56).toFixed(2)}
                    </p>
                    <button
                      onClick={(e) => handleAddToCart(e, product)}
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
            ))
          ) : (
            <div className="col-span-4 text-center py-12">
              <p className="text-muted-foreground">
                No products available yet.
              </p>
              <Link
                to="/admin/add-product"
                className="text-primary hover:underline mt-2 inline-block"
              >
                Add your first product
              </Link>
            </div>
          )}
        </div>
      </section>

      <Footer />
    </div>
  );
};

export default Home;
