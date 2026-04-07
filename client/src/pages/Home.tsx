import React, { useEffect, useMemo, useRef, useState } from "react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, Heart } from "lucide-react";
import { useCart } from "../context/CartContext";
import { useToast } from "../context/ToastContext";
import { useWishlist } from "../context/WishlistContext";
import { apiService } from "../services/api";
import type {
  Category,
  CustomizableProductOption,
  Product,
  ReviewResponse,
} from "../services/api";
import TestimonialLoop from "../components/TestimonialLoop";
import { mockTestimonials } from "../data/mockTestimonials";
import { mockBrands } from "../data/mockBrands";
import FlowingMenu from "../components/FlowingMenu";
import { AVATAR_IMAGES } from "../config/images";
import {
  getCategoryImage,
  groupStorefrontCategoriesByCollection,
  sortStorefrontCategories,
  STOREFRONT_COLLECTIONS,
} from "../lib/categoryDisplay";
import ScrollToTopButton from "./ScrollToTopButton";

const CATEGORY_SLIDE_DURATION_MS = 420;

type CategoryCarouselCard = {
  id: "far-left" | "left" | "center" | "right" | "far-right";
  categoryIndex: number;
  position: -3 | -2 | -1 | 0 | 1 | 2 | 3;
};

function buildCategoryCarouselCards(
  activeIndex: number,
  categoryCount: number,
): CategoryCarouselCard[] {
  if (categoryCount <= 0) {
    return [];
  }

  if (categoryCount === 1) {
    return [{ id: "center", categoryIndex: 0, position: 0 }];
  }

  return [
    {
      id: "far-left",
      categoryIndex: (activeIndex - 2 + categoryCount) % categoryCount,
      position: -2,
    },
    {
      id: "left",
      categoryIndex: (activeIndex - 1 + categoryCount) % categoryCount,
      position: -1,
    },
    {
      id: "center",
      categoryIndex: activeIndex,
      position: 0,
    },
    {
      id: "right",
      categoryIndex: (activeIndex + 1) % categoryCount,
      position: 1,
    },
    {
      id: "far-right",
      categoryIndex: (activeIndex + 2) % categoryCount,
      position: 2,
    },
  ];
}

const Home: React.FC = () => {
  const CUSTOMIZABLE_MIN_PRODUCTS = 6;
  const CUSTOMIZABLE_MIN_COLLECTIONS = 3;

  const { addToCart, cartItems } = useCart();
  const { addToast } = useToast();
  const {
    addToWishlist,
    removeFromWishlist,
    isInWishlist,
    wishlistItems,
    isLoading: wishlistLoading,
  } = useWishlist();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [isDarkMode, setIsDarkMode] = useState(() =>
    document.documentElement.classList.contains("dark"),
  );
  const [addingProductIds, setAddingProductIds] = useState<Set<string>>(new Set());
  const [togglingProductId, setTogglingProductId] = useState<string | null>(null);
  const [testimonialReviews, setTestimonialReviews] = useState<ReviewResponse[]>([]);
  const [customizableProducts, setCustomizableProducts] = useState<
    CustomizableProductOption[]
  >([]);
  const [heroCategorySlugs, setHeroCategorySlugs] = useState<string[]>([]);
  const [activeCategoryIndex, setActiveCategoryIndex] = useState(0);
  const [carouselCards, setCarouselCards] = useState<CategoryCarouselCard[]>([]);
  const [isCategorySliding, setIsCategorySliding] = useState(false);
  const [isCategoryTeleporting, setIsCategoryTeleporting] = useState(false);
  const slideTimeoutRef = useRef<number | null>(null);
  const slideRafRef = useRef<number | null>(null);
  const settleRafRef = useRef<number | null>(null);

  const orderedCategories = useMemo(
    () => sortStorefrontCategories(categories),
    [categories],
  );

  const configuredHeroCategories = useMemo(() => {
    if (heroCategorySlugs.length === 0) {
      return [] as Category[];
    }

    const bySlug = new Map(orderedCategories.map((category) => [category.slug, category]));
    return heroCategorySlugs
      .map((slug) => bySlug.get(slug))
      .filter((value): value is Category => Boolean(value));
  }, [heroCategorySlugs, orderedCategories]);

  const customizableCategorySlugSet = useMemo(
    () =>
      new Set(
        customizableProducts
          .map((item) => item.categorySlug)
          .filter((value): value is string => Boolean(value)),
      ),
    [customizableProducts],
  );

  const customizableCategories = useMemo(
    () =>
      orderedCategories.filter((category) =>
        customizableCategorySlugSet.has(category.slug),
      ),
    [orderedCategories, customizableCategorySlugSet],
  );

  const customizableGrouped = useMemo(
    () => groupStorefrontCategoriesByCollection(customizableCategories),
    [customizableCategories],
  );

  const customizableCollectionCount = useMemo(
    () =>
      STOREFRONT_COLLECTIONS.filter(
        (collection) => customizableGrouped[collection.id].length > 0,
      ).length,
    [customizableGrouped],
  );

  const customizableBrowseReady =
    customizableProducts.length >= CUSTOMIZABLE_MIN_PRODUCTS &&
    customizableCollectionCount >= CUSTOMIZABLE_MIN_COLLECTIONS;

  const showcaseCategories = useMemo(
    () =>
      customizableBrowseReady && customizableCategories.length > 0
        ? customizableCategories
        : orderedCategories,
    [customizableBrowseReady, customizableCategories, orderedCategories],
  );

  const menuItems = useMemo(() => {
    const source =
      configuredHeroCategories.length > 0
        ? configuredHeroCategories
        : (
            customizableBrowseReady && customizableCategories.length > 0
              ? customizableCategories
              : orderedCategories
          ).slice(0, 4);

    if (source.length === 0) {
      return [
        {
          link: "/category/all",
          text: "All Products",
          image: getCategoryImage("chopping-boards", "hero"),
        },
      ];
    }

    return source.map((category) => ({
      link: `/category/${category.slug}`,
      text: category.name,
      image: getCategoryImage(category.slug, "hero", category.image_url),
    }));
  }, [
    configuredHeroCategories,
    customizableBrowseReady,
    customizableCategories,
    orderedCategories,
  ]);

  const testimonialItems = useMemo(() => {
    if (testimonialReviews.length === 0) {
      return mockTestimonials;
    }

    const fallbackAvatars = [
      AVATAR_IMAGES.avatar1,
      AVATAR_IMAGES.avatar2,
      AVATAR_IMAGES.avatar3,
      AVATAR_IMAGES.avatar4,
    ];

    return testimonialReviews.map((review, index) => ({
      name: review.user_display_name || "Verified Customer",
      role: review.product_name ? `${review.product_name} buyer` : "Verified buyer",
      text: review.comment,
      rating: Math.max(1, Math.min(5, review.rating || 5)),
      avatar:
        review.user_avatar_url ||
        fallbackAvatars[index % fallbackAvatars.length],
    }));
  }, [testimonialReviews]);

  const trendingProducts = useMemo(() => {
    return [...products]
      .sort((a, b) => {
        const soldDiff = (b.totalSold ?? 0) - (a.totalSold ?? 0);
        if (soldDiff !== 0) return soldDiff;
        return (b.reviews ?? 0) - (a.reviews ?? 0);
      })
      .slice(0, 4);
  }, [products]);

  const categoryCount = showcaseCategories.length;
  const expectedCarouselCardCount =
    categoryCount <= 1 ? categoryCount : 5;
  const currentCategoryNumber =
    categoryCount === 0
      ? 0
      : ((activeCategoryIndex % categoryCount) + categoryCount) % categoryCount + 1;

  useEffect(() => {
    if (categoryCount === 0) {
      setCarouselCards([]);
      setActiveCategoryIndex(0);
      return;
    }

    if (activeCategoryIndex >= categoryCount) {
      setActiveCategoryIndex(0);
    }
  }, [activeCategoryIndex, categoryCount]);

  useEffect(() => {
    if (categoryCount === 0 || isCategorySliding) {
      return;
    }

    setCarouselCards((prev) => {
      const hasInvalidCardState =
        prev.length !== expectedCarouselCardCount ||
        prev.some(
          (card) => card.categoryIndex < 0 || card.categoryIndex >= categoryCount,
        );

      if (!hasInvalidCardState) {
        return prev;
      }

      const safeActiveIndex = Math.min(activeCategoryIndex, categoryCount - 1);
      return buildCategoryCarouselCards(safeActiveIndex, categoryCount);
    });
  }, [
    activeCategoryIndex,
    categoryCount,
    expectedCarouselCardCount,
    isCategorySliding,
  ]);

  const clearSlideSchedulers = () => {
    if (slideTimeoutRef.current !== null) {
      window.clearTimeout(slideTimeoutRef.current);
      slideTimeoutRef.current = null;
    }

    if (slideRafRef.current !== null) {
      window.cancelAnimationFrame(slideRafRef.current);
      slideRafRef.current = null;
    }

    if (settleRafRef.current !== null) {
      window.cancelAnimationFrame(settleRafRef.current);
      settleRafRef.current = null;
    }
  };

  useEffect(
    () => () => {
      clearSlideSchedulers();
    },
    [],
  );

  const categoryCardsWithData = useMemo(
    () =>
      carouselCards
        .map((card) => ({
          ...card,
          category: showcaseCategories[card.categoryIndex],
        }))
        .filter((card) => Boolean(card.category)),
    [carouselCards, showcaseCategories],
  );

  const getCardVisualState = (position: CategoryCarouselCard["position"]) => {
    if (position === -3) {
      return { x: -980, scale: 0.52, opacity: 0, blur: 6, zIndex: 3 };
    }

    if (position === -2) {
      return { x: -620, scale: 0.58, opacity: 0.16, blur: 3, zIndex: 6 };
    }

    if (position === -1) {
      return { x: -390, scale: 0.74, opacity: 0.44, blur: 1.6, zIndex: 12 };
    }

    if (position === 1) {
      return { x: 390, scale: 0.74, opacity: 0.44, blur: 1.6, zIndex: 12 };
    }

    if (position === 2) {
      return { x: 620, scale: 0.58, opacity: 0.16, blur: 3, zIndex: 6 };
    }

    if (position === 3) {
      return { x: 980, scale: 0.52, opacity: 0, blur: 6, zIndex: 3 };
    }

    return { x: 0, scale: 1, opacity: 1, blur: 0, zIndex: 24 };
  };

  useEffect(() => {
    const root = document.documentElement;
    const observer = new MutationObserver(() => {
      setIsDarkMode(root.classList.contains("dark"));
    });

    observer.observe(root, {
      attributes: true,
      attributeFilter: ["class"],
    });

    return () => observer.disconnect();
  }, []);

  const handleSlidePrev = () => {
    if (categoryCount <= 1 || isCategorySliding) return;

    clearSlideSchedulers();

    setIsCategorySliding(true);
    setIsCategoryTeleporting(false);
    setCarouselCards((prev) =>
      prev.map((card) => ({
        ...card,
        position: (card.position + 1) as CategoryCarouselCard["position"],
      })),
    );

    slideTimeoutRef.current = window.setTimeout(() => {
      setCarouselCards((prev) => {
        const centerCard = prev.find((card) => card.position === 0);
        if (!centerCard) {
          return buildCategoryCarouselCards(
            (activeCategoryIndex - 1 + categoryCount) % categoryCount,
            categoryCount,
          );
        }

        return prev.map((card) => {
          if (card.position === 3) {
            return {
              ...card,
              position: -2,
              categoryIndex:
                (centerCard.categoryIndex - 2 + categoryCount) % categoryCount,
            };
          }

          return card;
        });
      });
      setActiveCategoryIndex((prev) => (prev - 1 + categoryCount) % categoryCount);
      setIsCategoryTeleporting(true);

      slideRafRef.current = window.requestAnimationFrame(() => {
        settleRafRef.current = window.requestAnimationFrame(() => {
          setIsCategoryTeleporting(false);
          setIsCategorySliding(false);
          clearSlideSchedulers();
        });
      });
    }, CATEGORY_SLIDE_DURATION_MS);
  };

  const handleSlideNext = () => {
    if (categoryCount <= 1 || isCategorySliding) return;

    clearSlideSchedulers();

    setIsCategorySliding(true);
    setIsCategoryTeleporting(false);
    setCarouselCards((prev) =>
      prev.map((card) => ({
        ...card,
        position: (card.position - 1) as CategoryCarouselCard["position"],
      })),
    );

    slideTimeoutRef.current = window.setTimeout(() => {
      setCarouselCards((prev) => {
        const centerCard = prev.find((card) => card.position === 0);
        if (!centerCard) {
          return buildCategoryCarouselCards(
            (activeCategoryIndex + 1) % categoryCount,
            categoryCount,
          );
        }

        return prev.map((card) => {
          if (card.position === -3) {
            return {
              ...card,
              position: 2,
              categoryIndex: (centerCard.categoryIndex + 2) % categoryCount,
            };
          }

          return card;
        });
      });
      setActiveCategoryIndex((prev) => (prev + 1) % categoryCount);
      setIsCategoryTeleporting(true);

      slideRafRef.current = window.requestAnimationFrame(() => {
        settleRafRef.current = window.requestAnimationFrame(() => {
          setIsCategoryTeleporting(false);
          setIsCategorySliding(false);
          clearSlideSchedulers();
        });
      });
    }, CATEGORY_SLIDE_DURATION_MS);
  };

  // Scroll to top on page load
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  // Fetch featured products
  useEffect(() => {
    const fetchProducts = async () => {
      try {
        setLoading(true);
        const [
          productsData,
          categoriesData,
          testimonialsData,
          customizableProductsData,
          storefrontSettings,
        ] = await Promise.all([
          apiService.getProducts({ page_size: 24 }),
          apiService.getCategories(),
          apiService.reviews.getTestimonials().catch(() => []),
          apiService.getCustomizableProducts().catch(() => []),
          apiService.getStorefrontSettings().catch(() => null),
        ]);
        setProducts(productsData);
        setCategories(categoriesData);
        setTestimonialReviews(Array.isArray(testimonialsData) ? testimonialsData : []);
        setCustomizableProducts(
          Array.isArray(customizableProductsData) ? customizableProductsData : [],
        );
        setHeroCategorySlugs(storefrontSettings?.hero_category_slugs || []);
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

      const cartQty = cartItems
        .filter((item) => !item.isPersonalized && item.productId === parseInt(product.id))
        .reduce((sum, item) => sum + item.quantity, 0);
      const stockLimit = typeof product.totalStock === "number" ? product.totalStock : undefined;

      if (typeof stockLimit === "number" && stockLimit > 0 && cartQty >= stockLimit) {
        addToast(`Maximum available stock reached for ${product.name}`, "info");
        return;
      }

    if (!product.inStock) {
      addToast(`${product.name} is out of stock`, "error");
      return;
    }

    try {
        setAddingProductIds((prev) => new Set(prev).add(product.id));
      await addToCart({
        id: product.id,
        productId: parseInt(product.id),
        name: product.name,
        price: product.price,
        quantity: product.minimumQuantity || 1,
        image: product.image,
        isAvailable: product.inStock,
        availableStock: product.totalStock,
        isPersonalized: false,
      });
      addToast("Added to cart!", "success");
    } catch {
      addToast("Failed to add to cart", "error");
      } finally {
        setAddingProductIds((prev) => {
          const next = new Set(prev);
          next.delete(product.id);
          return next;
        });
    }
  };

  const handleToggleWishlist = async (e: React.MouseEvent, product: Product) => {
    e.preventDefault();
    e.stopPropagation();

    if (togglingProductId === product.id || wishlistLoading) {
      return;
    }

    const productIdNum = parseInt(product.id);
    if (isNaN(productIdNum)) {
      addToast("Invalid product ID", "error");
      return;
    }

    try {
      setTogglingProductId(product.id);

      if (isInWishlist(productIdNum)) {
        const wishlistItem = wishlistItems.find((item) => item.product_id === productIdNum);
        if (wishlistItem) {
          await removeFromWishlist(wishlistItem.id);
          addToast("Removed from wishlist", "success");
        }
      } else {
        await addToWishlist(productIdNum, {
          product_name: product.name,
          product_price: product.price,
          product_image: product.image,
          product_category: product.category,
          product_description: product.description,
        });
        addToast("Added to wishlist!", "success");
      }
    } catch {
      addToast("Failed to update wishlist", "error");
    } finally {
      setTogglingProductId(null);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col bg-background">
      <Header />

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-br from-primary/5 via-background to-background">
        {/* Decorative background elements */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-20 right-10 w-72 h-72 bg-primary/5 rounded-full blur-3xl"></div>
          <div className="absolute bottom-20 left-10 w-96 h-96 bg-primary/3 rounded-full blur-3xl"></div>
        </div>

        <div className="max-w-7xl mx-auto px-4 md:px-10 py-20 md:py-10 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16 items-center"> 
            <div className="space-y-8 animate-slideInLeft">
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 border border-primary/20">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
                </span>
                <span className="text-sm font-medium text-foreground">
                  Trusted by 50K+ Customers
                </span>
              </div>

              <h1 className="text-5xl md:text-6xl lg:text-7xl font-bold tracking-tight text-foreground leading-tight">
                Make It{" "}
                <span className="text-primary relative inline-block">
                  Yours
                  <svg
                    className="absolute -bottom-2 left-0 w-full"
                    height="8"
                    viewBox="0 0 200 8"
                    fill="none"
                  >
                    <path
                      d="M1 5.5C40 2.5 80 1 120 2.5C160 4 180 5.5 199 6"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
              </h1>

              <p className="text-lg md:text-xl text-muted-foreground max-w-lg leading-relaxed">
                Design personalized products that express your unique style.
                From chopping boards to kitchen knives, create something special
                today.
              </p>

              <div className="flex flex-wrap gap-4 pt-2">
                <Link
                  to="/design"
                  className="group h-14 px-8 flex items-center justify-center rounded-full bg-primary text-primary-foreground text-base font-bold hover:shadow-lg hover:shadow-primary/50 hover:scale-105 transition-all duration-300 relative overflow-hidden"
                >
                  <span className="relative z-10 flex items-center gap-2">
                    Start Designing
                    <svg
                      className="w-5 h-5 group-hover:translate-x-1 transition-transform"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M13 7l5 5m0 0l-5 5m5-5H6"
                      />
                    </svg>
                  </span>
                </Link>
                <Link
                  to="/category/all"
                  className="h-14 px-8 flex items-center justify-center rounded-full bg-background border-2 border-border text-foreground hover:border-primary hover:bg-primary/5 hover:scale-105 transition-all duration-300 font-semibold"
                >
                  Browse Products
                </Link>
              </div>

              {/* Quick stats */}
              <div className="flex flex-wrap items-center gap-8 pt-4 border-t border-border/50">
                <div className="flex items-center gap-3">
                  <div className="flex -space-x-2.5">
                    {[
                      AVATAR_IMAGES.avatar1,
                      AVATAR_IMAGES.avatar2,
                      AVATAR_IMAGES.avatar3,
                      AVATAR_IMAGES.avatar4,
                    ].map((src, i) => (
                      <img
                        key={i}
                        src={src}
                        alt=""
                        className="w-8 h-8 rounded-full object-cover border-2 border-background ring-1 ring-border/30"
                      />
                    ))}
                    <div className="w-8 h-8 rounded-full bg-primary/10 border-2 border-background flex items-center justify-center">
                      <span className="text-[10px] font-bold text-primary">
                        +50K
                      </span>
                    </div>
                  </div>
                  <div className="text-sm">
                    <p className="font-semibold text-foreground">50,000+</p>
                    <p className="text-muted-foreground text-xs">
                      Happy Creators
                    </p>
                  </div>
                </div>
                <div className="h-8 w-px bg-border/50 hidden sm:block"></div>
                <div className="flex items-center gap-2">
                  <div className="flex gap-0.5">
                    {[1, 2, 3, 4, 5].map((i) => (
                      <svg
                        key={i}
                        className="w-4 h-4 fill-yellow-400"
                        viewBox="0 0 20 20"
                      >
                        <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                      </svg>
                    ))}
                  </div>
                  <div className="text-sm">
                    <p className="font-semibold text-foreground">4.9/5</p>
                    <p className="text-muted-foreground text-xs">Avg. Rating</p>
                  </div>
                </div>
              </div>
            </div>
            <div className="relative h-96 lg:h-[550px] rounded-3xl overflow-hidden animate-slideInRight shadow-2xl">
              <FlowingMenu
                items={menuItems}
                speed={15}
                textColor="hsl(var(--primary))"
                bgColor={
                  isDarkMode
                    ? "hsl(222.2 84% 4.9%)"
                    : "hsl(var(--primary-foreground))"
                }
                marqueeBgColor="hsl(var(--primary))"
                marqueeTextColor="hsl(var(--primary-foreground))"
                borderColor="hsl(222.2 84% 15%)"
              />
            </div>
          </div>
        </div>
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-1/4 -left-20 w-48 h-48 bg-primary/4 rounded-full blur-2xl"></div>
          <div className="absolute bottom-1/4 -right-20 w-64 h-64 bg-primary/3 rounded-full blur-3xl"></div>
        </div>

        <div className="max-w-7xl mx-auto px-4 md:px-10 relative z-10">
          {/* Section header */}
          {/* Brands Loop - Fixed Width */}
            <div
              className="relative"
              style={{
                ["--testimonialloop-fadeColor" as string]: "hsl(var(--background))",
              }}
            >
              {/* Outer container with fixed width */}
              <div className="mx-auto w-[1200px] overflow-hidden flex items-center h-[120px] px-4 md:px-10">
                <TestimonialLoop
                  testimonials={[
                    ...mockBrands,
                    ...mockBrands, // duplicate for seamless loop
                  ].map((brand) => ({
                    node: (
                      <a
                        href={brand.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Visit ${brand.name}`}
                        className="flex flex-col items-center justify-center w-36 h-24 mx-4 transition-transform duration-300 hover:scale-105"
                      >
                        <img
                          src={brand.logo}
                          alt={brand.name}
                          className="w-24 h-16 object-contain opacity-70 mt-20 grayscale hover:grayscale-0 hover:opacity-100 transition-all duration-300"
                          loading="lazy"
                        />
                      </a>
                    ),
                    title: brand.name,
                    ariaLabel: `Visit ${brand.name} (${brand.url})`,
                  }))}
                  speed={20}
                  direction="left"
                  itemHeight={100}
                  gap={50}
                  hoverSpeed={20}
                  ariaLabel="Trusted kitchen brands"
                />
              </div>
            </div>
          </div>
        </section>

      {/* How it Works Section */}
      <section className="max-w-7xl mx-auto px-4 md:px-10 py-16 md:py-24">
        <div className="text-center mb-14">
          <span className="inline-block text-xs font-bold tracking-[0.2em] uppercase text-primary mb-3">
            How It Works
          </span>
          <h2 className="text-3xl md:text-5xl font-bold mb-4 text-foreground">
            Create in 3 Simple Steps
          </h2>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            From idea to your doorstep — designing custom products has never
            been easier
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 relative">
          {/* Connecting line (desktop only) */}
          <div className="hidden md:block absolute top-[52px] left-[calc(16.67%+32px)] right-[calc(16.67%+32px)] h-[2px] bg-gradient-to-r from-primary/30 via-primary/20 to-primary/30"></div>

          {[
            {
              step: "01",
              icon: (
                <svg
                  className="w-7 h-7"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01"
                  />
                </svg>
              ),
              title: "Choose & Design",
              description:
                "Pick a product and use our intuitive editor to upload art, add text, and customize colors",
            },
            {
              step: "02",
              icon: (
                <svg
                  className="w-7 h-7"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z"
                  />
                </svg>
              ),
              title: "We Print & Craft",
              description:
                "Our team prints your design on premium materials with industry-leading quality",
            },
            {
              step: "03",
              icon: (
                <svg
                  className="w-7 h-7"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M13 10V3L4 14h7v7l9-11h-7z"
                  />
                </svg>
              ),
              title: "Fast Delivery",
              description:
                "Receive your one-of-a-kind product at your door within days, not weeks",
            },
          ].map((feature, idx) => (
            <div key={idx} className="group relative text-center">
              {/* Step number circle */}
              <div className="relative mx-auto mb-6 w-[104px] h-[104px]">
                <div className="absolute inset-0 rounded-full bg-primary/5 group-hover:bg-primary/10 transition-colors duration-300"></div>
                <div className="absolute inset-3 rounded-full bg-card border-2 border-border group-hover:border-primary/50 shadow-sm group-hover:shadow-lg flex items-center justify-center text-primary transition-all duration-300">
                  {feature.icon}
                </div>
                <span className="absolute -top-1 -right-1 w-8 h-8 rounded-full bg-primary text-primary-foreground text-xs font-bold flex items-center justify-center shadow-md">
                  {feature.step}
                </span>
              </div>
              <h3 className="text-xl font-bold mb-2 text-foreground">
                {feature.title}
              </h3>
              <p className="text-muted-foreground leading-relaxed max-w-xs mx-auto text-sm">
                {feature.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Featured Categories */}
      <section className="relative py-16 md:py-24 bg-muted/20">
        <div className="max-w-7xl mx-auto px-4 md:px-10">
          <div className="text-center mb-14">
            <span className="inline-block text-xs font-bold tracking-[0.2em] uppercase text-primary mb-3">
              Collections
            </span>
            <h2 className="text-3xl md:text-5xl font-bold mb-4 text-foreground">
              Shop by Category
            </h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              Browse by collection first, then slide through categories without visual overload
            </p>
          </div>

          {categoryCount > 0 ? (
            <div className="relative mx-auto max-w-[1400px]">
              <div className="relative h-[460px] sm:h-[560px] md:h-[640px]">
                {categoryCardsWithData.map((card) => {
                  if (!card.category) {
                    return null;
                  }

                  const visual = getCardVisualState(card.position);
                  const isCenter = card.position === 0;
                  const isSide = Math.abs(card.position) === 1;
                  const isVisibleDesktop = Math.abs(card.position) <= 2;
                  const visibilityClass = isCenter
                    ? "flex"
                    : isVisibleDesktop
                      ? "hidden md:flex"
                      : "hidden";
                  const titleClass = isCenter
                    ? "mt-4 text-xl md:text-3xl font-bold text-foreground"
                    : "mt-3 text-sm font-semibold text-muted-foreground";

                  return (
                    <Link
                      key={card.id}
                      to={`/category/${card.category.slug}`}
                      onClick={(event) => {
                        if (isCategorySliding) {
                          event.preventDefault();
                          return;
                        }

                        if (card.position === 0) {
                          // Allow default Link navigation for the active center card.
                          return;
                        }

                        event.preventDefault();

                        if (card.position > 0) {
                          handleSlideNext();
                          return;
                        }

                        if (card.position < 0) {
                          handleSlidePrev();
                        }
                      }}
                      className={`group absolute left-1/2 top-1/2 -translate-y-1/2 flex flex-col items-center w-[min(96vw,760px)] px-4 sm:px-8 md:px-12 ${
                        isCategoryTeleporting
                          ? "transition-none"
                          : "transition-[transform,opacity,filter] duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                      } will-change-transform ${visibilityClass} ${
                        isCategorySliding
                          ? "pointer-events-none"
                          : "pointer-events-auto"
                      }`}
                      style={{
                        transform: `translate3d(calc(-50% + ${visual.x}px), -50%, 0) scale(${visual.scale})`,
                        opacity: visual.opacity,
                        filter: `blur(${visual.blur}px)`,
                        zIndex: visual.zIndex,
                      }}
                      aria-label={`Browse ${card.category.name}`}
                    >
                      <div
                        className={`pointer-events-none absolute bottom-[26px] left-1/2 -translate-x-1/2 rounded-full bg-black/25 blur-2xl transition-all duration-300 ${
                          isCenter
                            ? "h-10 w-72 sm:w-80 md:w-[26rem] opacity-100"
                            : "h-8 w-52 opacity-55"
                        }`}
                      ></div>
                      <img
                        src={getCategoryImage(
                          card.category.slug,
                          "category",
                          card.category.image_url,
                        )}
                        alt={card.category.name}
                        className={`relative z-10 w-full object-contain transition-transform duration-500 ${
                          isCenter
                            ? "h-[320px] sm:h-[400px] md:h-[500px] group-hover:scale-[1.03] drop-shadow-[0_24px_24px_rgba(15,23,42,0.26)]"
                            : "h-52 lg:h-60 drop-shadow-[0_18px_20px_rgba(15,23,42,0.18)]"
                        }`}
                      />
                      <h3 className={`${titleClass} text-center`}>{card.category.name}</h3>
                      {isSide && (
                        <span className="text-xs text-muted-foreground/80 mt-1 tracking-wide uppercase">
                          Preview
                        </span>
                      )}
                    </Link>
                  );
                })}

                <button
                  onClick={handleSlidePrev}
                  disabled={categoryCount <= 1 || isCategorySliding}
                  className="absolute left-0 md:left-4 top-1/2 -translate-y-1/2 size-11 rounded-full border border-border bg-background/90 text-foreground hover:border-primary hover:text-primary disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center justify-center z-30"
                  aria-label="Previous categories"
                  title="Previous categories"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>

                <button
                  onClick={handleSlideNext}
                  disabled={categoryCount <= 1 || isCategorySliding}
                  className="absolute right-0 md:right-4 top-1/2 -translate-y-1/2 size-11 rounded-full border border-border bg-background/90 text-foreground hover:border-primary hover:text-primary disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center justify-center z-30"
                  aria-label="Next categories"
                  title="Next categories"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>

              <p className="text-sm text-muted-foreground text-center mt-2">
                Showing {currentCategoryNumber} of {categoryCount} categories
              </p>
            </div>
          ) : (
            <div className="text-center text-muted-foreground py-8">
              No categories available yet.
            </div>
          )}
        </div>
      </section>

      {/* Testimonials Section */}
      <section className="relative py-16 md:py-24 overflow-hidden bg-gradient-to-b from-muted/30 via-background to-background">
        {/* Decorative elements */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-1/4 left-0 w-64 h-64 bg-primary/5 rounded-full blur-3xl"></div>
          <div className="absolute bottom-1/4 right-0 w-96 h-96 bg-primary/3 rounded-full blur-3xl"></div>
        </div>

        <div className="max-w-7xl mx-auto px-4 md:px-10 relative z-10">
          {/* Section Header */}
          <div className="text-center mb-12 max-w-3xl mx-auto">
            <div className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-full bg-gradient-to-r from-primary/10 to-primary/5 border border-primary/20 mb-6 shadow-sm">
              <div className="flex gap-0.5">
                {[...Array(5)].map((_, i) => (
                  <svg
                    key={i}
                    className="w-4 h-4 fill-yellow-400"
                    viewBox="0 0 20 20"
                  >
                    <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                  </svg>
                ))}
              </div>
              <span className="text-sm font-semibold text-foreground">
                4.9 out of 5
              </span>
              <span className="text-xs text-muted-foreground">•</span>
              <span className="text-sm text-muted-foreground">
                2,847 reviews
              </span>
            </div>

            <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold mb-4 text-foreground tracking-tight">
              Loved by Thousands of{" "}
              <span className="text-primary">Creators</span>
            </h2>
            <p className="text-base md:text-lg text-muted-foreground leading-relaxed">
              Don't just take our word for it — hear from customers who've
              transformed their ideas into reality
            </p>
          </div>

          {/* Testimonial Loop */}
          <div
            className="relative mb-14"
            style={{
              ["--testimonialloop-fadeColor" as string]:
                "hsl(var(--background))",
            }}
          >
            <div style={{ height: "280px" }} className="flex items-center">
              <TestimonialLoop
                testimonials={testimonialItems.map((testimonial) => ({
                  node: (
                    <div className="group relative bg-card backdrop-blur-sm rounded-2xl border border-border/60 hover:border-primary/40 p-6 transition-all duration-500 w-[360px] h-[260px] flex flex-col shadow-sm hover:shadow-xl hover:-translate-y-1">
                      {/* Gradient overlay on hover */}
                      <div className="absolute inset-0 bg-gradient-to-br from-primary/[0.02] via-transparent to-primary/[0.02] opacity-0 group-hover:opacity-100 transition-opacity duration-500 rounded-2xl pointer-events-none"></div>

                      {/* Subtle pattern overlay */}
                      <div
                        className="absolute inset-0 opacity-[0.015] rounded-2xl pointer-events-none"
                        style={{
                          backgroundImage:
                            "radial-gradient(circle at 1px 1px, currentColor 1px, transparent 0)",
                          backgroundSize: "24px 24px",
                        }}
                      ></div>

                      {/* Rating stars with background */}
                      <div className="flex items-center gap-0.5 mb-4 relative z-10">
                        <div className="flex gap-0.5 px-2 py-1 rounded-md bg-yellow-400/10">
                          {[...Array(testimonial.rating)].map((_, i) => (
                            <svg
                              key={i}
                              className="w-4 h-4 fill-yellow-400 drop-shadow-sm"
                              viewBox="0 0 20 20"
                            >
                              <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                            </svg>
                          ))}
                        </div>
                      </div>

                      {/* Testimonial text */}
                      <p className="text-foreground/85 mb-5 leading-relaxed relative z-10 text-[13px] flex-grow overflow-hidden font-medium">
                        <span className="line-clamp-4">
                          "{testimonial.text}"
                        </span>
                      </p>

                      {/* Author info with refined styling */}
                      <div className="flex items-center gap-3 relative z-10 mt-auto pt-4 border-t border-border/40">
                        <div className="relative flex-shrink-0">
                          <img
                            src={testimonial.avatar}
                            alt={testimonial.name}
                            className="w-10 h-10 rounded-full object-cover ring-2 ring-background shadow-md"
                            style={{ height: "40px", width: "40px" }}
                          />
                          <div className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 bg-green-500 rounded-full border-2 border-background"></div>
                        </div>
                        <div className="overflow-hidden min-w-0 flex-1">
                          <p className="font-semibold text-foreground text-[13px] truncate leading-tight mb-0.5">
                            {testimonial.name}
                          </p>
                          <p className="text-[11px] text-muted-foreground truncate leading-tight">
                            {testimonial.role}
                          </p>
                        </div>
                        <svg
                          className="w-5 h-5 text-primary/20 flex-shrink-0"
                          fill="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path d="M14.017 21v-7.391c0-5.704 3.731-9.57 8.983-10.609l.995 2.151c-2.432.917-3.995 3.638-3.995 5.849h4v10h-9.983zm-14.017 0v-7.391c0-5.704 3.748-9.57 9-10.609l.996 2.151c-2.433.917-3.996 3.638-3.996 5.849h3.983v10h-9.983z" />
                        </svg>
                      </div>
                    </div>
                  ),
                  title: testimonial.name,
                  ariaLabel: `Testimonial from ${testimonial.name}, ${testimonial.role}`,
                }))}
                speed={40}
                direction="right"
                itemHeight={260}
                gap={24}
                hoverSpeed={0}
                ariaLabel="Customer testimonials"
              />
            </div>
          </div>

          {/* Trust indicators with refined design */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 max-w-5xl mx-auto">
            {[
              {
                icon: (
                  <svg
                    className="w-6 h-6"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                    />
                  </svg>
                ),
                value: "50K+",
                label: "Happy Customers",
                description: "Worldwide",
                color: "from-emerald-500/10 to-green-500/5",
                iconBg:
                  "bg-emerald-500/10 group-hover:bg-emerald-500 group-hover:text-white",
              },
              {
                icon: (
                  <svg
                    className="w-6 h-6"
                    fill="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z" />
                  </svg>
                ),
                value: "4.9",
                label: "Average Rating",
                description: "From 2,847 reviews",
                color: "from-amber-500/10 to-yellow-500/5",
                iconBg:
                  "bg-amber-500/10 group-hover:bg-amber-500 group-hover:text-white",
              },
              {
                icon: (
                  <svg
                    className="w-6 h-6"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z"
                    />
                  </svg>
                ),
                value: "100K+",
                label: "Products Created",
                description: "And counting",
                color: "from-purple-500/10 to-pink-500/5",
                iconBg:
                  "bg-purple-500/10 group-hover:bg-purple-500 group-hover:text-white",
              },
            ].map((stat, idx) => (
              <div
                key={idx}
                className="group relative overflow-hidden rounded-2xl bg-card backdrop-blur-sm border border-border/60 hover:border-primary/40 p-6 transition-all duration-500 hover:shadow-lg hover:-translate-y-1"
              >
                <div
                  className={`absolute inset-0 bg-gradient-to-br ${stat.color} opacity-0 group-hover:opacity-100 transition-opacity duration-500`}
                ></div>
                <div className="relative z-10 flex items-start gap-4">
                  <div
                    className={`w-12 h-12 rounded-xl ${stat.iconBg} flex items-center justify-center text-current transition-all duration-500 flex-shrink-0 shadow-sm`}
                  >
                    {stat.icon}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-3xl font-bold text-foreground mb-1 leading-none">
                      {stat.value}
                    </p>
                    <p className="text-sm font-semibold text-foreground mb-0.5">
                      {stat.label}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {stat.description}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Featured Products */}
      <section className="max-w-7xl mx-auto px-4 md:px-10 py-16 md:py-24">
        <div className="flex items-end justify-between mb-14">
          <div>
            <span className="inline-block text-xs font-bold tracking-[0.2em] uppercase text-primary mb-3">
              Featured
            </span>
            <h2 className="text-3xl md:text-5xl font-bold text-foreground mb-2">
              Trending Now
            </h2>
            <p className="text-muted-foreground text-lg">
              Discover our most popular designs
            </p>
          </div>
          <Link
            to="/category/all"
            className="hidden sm:flex items-center gap-2 px-5 py-2.5 rounded-full border border-border text-sm text-foreground font-semibold hover:border-primary hover:text-primary transition-all duration-300 group"
          >
            View All
            <svg
              className="w-5 h-5 group-hover:translate-x-1 transition-transform"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M17 8l4 4m0 0l-4 4m4-4H3"
              />
            </svg>
          </Link>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {loading ? (
            // Loading skeletons
            [1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="bg-card rounded-2xl overflow-hidden border border-border animate-pulse"
              >
                <div className="aspect-square bg-muted/50"></div>
                <div className="p-5 space-y-3">
                  <div className="h-5 bg-muted/50 rounded-lg"></div>
                  <div className="h-4 bg-muted/50 rounded-lg w-2/3"></div>
                  <div className="h-7 bg-muted/50 rounded-lg w-1/3"></div>
                </div>
              </div>
            ))
          ) : trendingProducts.length > 0 ? (
            trendingProducts.map((product, idx) => {
              const productIdNum = parseInt(product.id);
              const cartQty = cartItems
                .filter(
                  (item) =>
                    !item.isPersonalized && item.productId === productIdNum,
                )
                .reduce((sum, item) => sum + item.quantity, 0);
              const stockLimit =
                typeof product.totalStock === "number"
                  ? product.totalStock
                  : undefined;
              const isOutOfStock =
                (typeof stockLimit === "number" && stockLimit <= 0) ||
                !product.inStock;
              const isAtLimit =
                typeof stockLimit === "number" &&
                stockLimit > 0 &&
                cartQty >= stockLimit;
              const isAdding = addingProductIds.has(product.id);
              const addDisabled = isOutOfStock || isAdding || isAtLimit;
              const statusText = isAdding
                  ? "Adding to cart..."
                  : isAtLimit
                    ? `Max in cart reached (${stockLimit})`
                    : typeof stockLimit === "number" && stockLimit > 0 && stockLimit <= 3
                      ? `Low stock: only ${stockLimit} left`
                      : null;
              const buttonTitle = isOutOfStock ? "Pre-order" : (statusText || "Add to cart");

              return (
                  <Link
                  key={product.id}
                  to={`/product/${product.slug}`}
                  className="group bg-card rounded-2xl overflow-hidden border border-border hover:border-primary/50 hover:shadow-xl hover:-translate-y-1 transform transition-all duration-300"
                  style={{
                    animation: `slideInUp 0.6s ease-out ${
                      0.4 + idx * 0.1
                    }s backwards`,
                  }}
                >
                <div className="aspect-square bg-gradient-to-br from-primary/5 to-transparent group-hover:from-primary/10 transition-all duration-300 relative overflow-hidden">
                  {product.image ? (
                    <>
                      <img
                        src={product.image}
                        alt={product.name}
                        className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
                    </>
                  ) : (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className="text-5xl font-black text-primary/30">
                        {product.name.charAt(0)}
                      </span>
                    </div>
                  )}

                  {/* Out of Stock Indicator */}
                  {isOutOfStock && (
                    <div className="absolute top-4 left-4 px-3 py-1 rounded-full bg-red-500 text-white text-xs font-bold shadow-lg z-20">
                      Out of Stock
                    </div>
                  )}

                  {/* Wishlist Button */}
                  <button
                    onClick={(e) => handleToggleWishlist(e, product)}
                    disabled={togglingProductId === product.id || wishlistLoading}
                    className="absolute top-3 right-3 z-20 bg-white/90 dark:bg-gray-900/90 backdrop-blur-sm p-2.5 rounded-full shadow-lg hover:bg-red-500/10 dark:hover:bg-red-500/20 hover:border-red-500 hover:scale-110 active:scale-95 transition-all duration-300 border border-border/50 hover:border-red-500/50 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
                    aria-label={
                      isInWishlist(productIdNum)
                        ? `Remove ${product.name} from wishlist`
                        : `Add ${product.name} to wishlist`
                    }
                    title={
                      isInWishlist(productIdNum)
                        ? `Remove ${product.name} from wishlist`
                        : `Add ${product.name} to wishlist`
                    }
                  >
                    {togglingProductId === product.id ? (
                      <svg
                        className="size-5 animate-spin text-muted-foreground"
                        fill="none"
                        viewBox="0 0 24 24"
                      >
                        <circle
                          className="opacity-25"
                          cx="12"
                          cy="12"
                          r="10"
                          stroke="currentColor"
                          strokeWidth="4"
                        />
                        <path
                          className="opacity-75"
                          fill="currentColor"
                          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                        />
                      </svg>
                    ) : isInWishlist(productIdNum) ? (
                      <Heart className="size-5 fill-red-500 text-red-500 hover:fill-red-600 hover:text-red-600 transition-all duration-300" />
                    ) : (
                      <Heart className="size-5 stroke-current hover:fill-red-500 hover:stroke-red-500 transition-all duration-300" />
                    )}
                  </button>

                  {/* Quick view badge */}
                  <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                    <span className="px-4 py-2 rounded-full bg-white/95 text-black font-semibold text-sm shadow-lg">
                      Quick View
                    </span>
                  </div>
                </div>
                <div className="p-5">
                  <h3 className="font-bold text-base mb-1.5 text-foreground group-hover:text-primary transition-colors duration-300 line-clamp-1">
                    {product.name}
                  </h3>
                  <p className="text-sm text-muted-foreground mb-4 line-clamp-2 leading-relaxed">
                    {product.description}
                  </p>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-[11px] text-muted-foreground mb-0.5">
                        Starting at
                      </p>
                      <p className="text-xl font-bold text-foreground">
                        ₱{product.price}
                      </p>
                    </div>
                    <button
                      onClick={(e) => handleAddToCart(e, product)}
                      disabled={addDisabled}
                      className="size-10 flex items-center justify-center rounded-full bg-primary text-primary-foreground hover:scale-110 hover:shadow-lg transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 disabled:hover:shadow-none"
                      aria-label="Add to cart"
                      title={buttonTitle}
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
                          d="M12 4v16m8-8H4"
                        />
                      </svg>
                    </button>
                  </div>
                  {statusText && (
                    <p className="mt-2 text-xs font-medium text-amber-600 dark:text-amber-400">
                      {statusText}
                    </p>
                  )}
                </div>
              </Link>
              );
            })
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

      {/* CTA Section */}
      <section className="max-w-7xl mx-auto px-4 md:px-10 py-16 md:py-24">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 px-8 py-16 md:px-16 md:py-20 text-center">
          {/* Decorative elements */}
          <div className="absolute inset-0 pointer-events-none overflow-hidden">
            <div className="absolute -top-24 -left-24 w-64 h-64 bg-blue-500/15 rounded-full blur-3xl"></div>
            <div className="absolute -bottom-24 -right-24 w-80 h-80 bg-purple-500/10 rounded-full blur-3xl"></div>
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-white/[0.02] rounded-full"></div>
          </div>
          <div className="relative z-10 max-w-2xl mx-auto">
            <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold text-white mb-4 leading-tight">
              Ready to Create Something Amazing?
            </h2>
            <p className="text-slate-300 text-lg mb-8 leading-relaxed">
              Join thousands of creators who are turning their ideas into custom
              products. Start designing for free today.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-4">
              <Link
                to="/design"
                className="h-14 px-10 flex items-center justify-center rounded-full bg-primary text-primary-foreground font-bold hover:opacity-90 hover:shadow-lg hover:shadow-primary/40 hover:scale-105 transition-all duration-300 text-base"
              >
                Start Designing Free
              </Link>
              <Link
                to="/category/all"
                className="h-14 px-10 flex items-center justify-center rounded-full border-2 border-slate-500/40 text-white font-semibold hover:bg-white/10 hover:border-slate-400/60 transition-all duration-300 text-base"
              >
                Browse Products
              </Link>
            </div>
          </div>
        </div>
      </section>

      <Footer />
      <ScrollToTopButton />
    </div>
  );
};

export default Home;
