import { useState, useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { Star, Heart, ArrowLeft, MessageSquare, X, ImageIcon, SlidersHorizontal } from "lucide-react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { apiService, type ReviewResponse } from "../services/api";
import { useToast } from "../context/ToastContext";
import { usePageTitle } from "../hooks/usePageTitle";

const ProductReviews = () => {
  const { productSlug } = useParams<{ productSlug: string }>();
  const { addToast } = useToast();

  const [reviews, setReviews] = useState<ReviewResponse[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(true);
  const [productName, setProductName] = useState<string>("");
  const [likingReviewId, setLikingReviewId] = useState<number | null>(null);
  const [selectedReviewImage, setSelectedReviewImage] = useState<string | null>(null);
  const [withImage, setWithImage] = useState(false);
  const [starFilter, setStarFilter] = useState<number | null>(null);
  const [showFilterSheet, setShowFilterSheet] = useState(false);

  const isAllComments = !withImage && starFilter === null;
  const hasActiveFilter = withImage || starFilter !== null;

  usePageTitle(productName ? `Reviews – ${productName}` : "Reviews");

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    if (!productSlug) return;
    const fetchData = async () => {
      try {
        setReviewsLoading(true);
        const [reviewData, productData] = await Promise.all([
          apiService.reviews.getByProduct(productSlug),
          apiService.getProductById(productSlug),
        ]);
        setReviews(reviewData);
        setProductName(productData.name);
      } catch {
        addToast("Failed to load reviews.", "error");
      } finally {
        setReviewsLoading(false);
      }
    };
    fetchData();
  }, [productSlug, addToast]);

  const averageRating =
    reviews.length > 0
      ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
      : 0;

  const renderStars = (rating: number) => (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={`size-4 ${
            star <= Math.round(rating)
              ? "fill-yellow-400 text-yellow-400"
              : "fill-gray-200 text-gray-200 dark:fill-gray-700 dark:text-gray-700"
          }`}
        />
      ))}
    </div>
  );

  const formatDate = (dateStr: string) =>
    new Date(dateStr).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });

  const handleToggleLike = async (reviewId: number) => {
    const current = reviews.find((r) => r.id === reviewId);
    if (!current) return;

    const optimisticLiked = !current.liked_by_current_user;
    const currentLikes = Number(current.likes_count || 0);
    const optimisticLikes = Math.max(0, currentLikes + (optimisticLiked ? 1 : -1));

    setLikingReviewId(reviewId);
    setReviews((prev) =>
      prev.map((r) =>
        r.id === reviewId
          ? { ...r, liked_by_current_user: optimisticLiked, likes_count: optimisticLikes }
          : r,
      ),
    );

    try {
      const response = await apiService.reviews.toggleLike(reviewId);
      setReviews((prev) =>
        prev.map((r) =>
          r.id === reviewId
            ? { ...r, liked_by_current_user: response.liked_by_current_user, likes_count: response.likes_count }
            : r,
        ),
      );
    } catch (error: unknown) {
      setReviews((prev) =>
        prev.map((r) =>
          r.id === reviewId
            ? { ...r, liked_by_current_user: Boolean(current.liked_by_current_user), likes_count: currentLikes }
            : r,
        ),
      );
      const status =
        typeof error === "object" && error !== null && "response" in error
          ? (error as { response?: { status?: number } }).response?.status
          : undefined;
      addToast(status === 401 ? "Please log in to like reviews." : "Failed to update review like.", "error");
    } finally {
      setLikingReviewId(null);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col w-full min-w-0 overflow-x-hidden">
      <Header />

      <main className="w-full min-w-0 max-w-2xl mx-auto px-4 sm:px-6 py-6 pb-24 animate-fadeIn">
        {/* Back link */}
        <Link
          to={`/product/${productSlug}`}
          className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors mb-6"
        >
          <ArrowLeft className="size-4" />
          Back to {productName || "product"}
        </Link>

        {/* Header */}
        <div className="flex items-center gap-3 mb-2">
          <div className="flex items-center gap-1.5">
            <Star className="size-5 fill-yellow-400 text-yellow-400" />
            <span className="text-xl font-bold text-foreground">{averageRating.toFixed(1)}</span>
          </div>
          <div>
            <p className="font-semibold text-foreground text-lg">Product Ratings</p>
            <p className="text-sm text-muted-foreground">
              {reviews.length} {reviews.length === 1 ? "review" : "reviews"}
            </p>
          </div>
        </div>

        {/* Filter button */}
        <div className="flex items-center justify-between mb-5">
          <p className="text-sm text-muted-foreground">
            {isAllComments && "Showing all reviews"}
            {withImage && starFilter === null && "With image"}
            {!withImage && starFilter !== null && `${starFilter}-star reviews`}
            {withImage && starFilter !== null && `${starFilter}-star with image`}
          </p>
          <button
            onClick={() => setShowFilterSheet(true)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-full border-2 text-sm font-semibold transition-all duration-200 ${
              hasActiveFilter
                ? "bg-primary text-primary-foreground border-primary"
                : "border-border text-foreground hover:border-primary"
            }`}
          >
            <SlidersHorizontal className="size-4" />
            Filter
            {hasActiveFilter && (
              <span className="size-2 rounded-full bg-primary-foreground inline-block" />
            )}
          </button>
        </div>

        <div className="border-b border-border mb-6" />

        {/* Reviews list */}
        {reviewsLoading ? (
          <div className="space-y-4 animate-pulse">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="rounded-2xl border border-border p-6">
                <div className="flex items-center gap-3 mb-3">
                  <div className="size-10 rounded-full bg-gray-200 dark:bg-gray-700" />
                  <div className="space-y-2">
                    <div className="h-4 w-24 bg-gray-200 dark:bg-gray-700 rounded" />
                    <div className="h-3 w-20 bg-gray-200 dark:bg-gray-700 rounded" />
                  </div>
                </div>
                <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-3/4" />
              </div>
            ))}
          </div>
        ) : reviews.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border p-16 text-center">
            <MessageSquare className="size-12 mx-auto mb-4 text-muted-foreground/40" />
            <h3 className="text-lg font-semibold text-foreground mb-2">No reviews yet</h3>
            <p className="text-muted-foreground text-sm">Be the first to review this product!</p>
          </div>
        ) : (
          <div className="space-y-4">
            {reviews
              .filter((r) => {
                if (withImage) {
                  const imgs = Array.isArray(r.image_urls) && r.image_urls.length > 0
                    ? r.image_urls
                    : r.image_url ? [r.image_url] : [];
                  if (imgs.length === 0) return false;
                }
                if (starFilter !== null && r.rating !== starFilter) return false;
                return true;
              })
              .map((review, i) => {
              const reviewImages =
                Array.isArray(review.image_urls) && review.image_urls.length > 0
                  ? review.image_urls
                  : review.image_url
                    ? [review.image_url]
                    : [];

              return (
                <div
                  key={review.id}
                  className="rounded-2xl border border-border p-5 bg-gray-50/30 dark:bg-gray-900/20 hover:border-primary/40 hover:shadow-md transition-all duration-300"
                  style={{ animation: `slideInUp 0.5s ease-out ${i * 0.06}s backwards` }}
                >
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <div className="size-11 rounded-full bg-primary/15 flex items-center justify-center flex-shrink-0">
                        <span className="text-sm font-bold text-primary">
                          {review.user_display_name.charAt(0).toUpperCase()}
                        </span>
                      </div>
                      <div>
                        <p className="font-semibold text-foreground text-sm">{review.user_display_name}</p>
                        <p className="text-xs text-muted-foreground">{formatDate(review.created_at)}</p>
                      </div>
                    </div>
                    {renderStars(review.rating)}
                  </div>

                  {review.title && (
                    <h4 className="font-bold text-foreground mb-1.5 text-sm">{review.title}</h4>
                  )}
                  <p className="text-muted-foreground/90 leading-relaxed text-sm">{review.comment}</p>

                  <div className="mt-4 flex items-end justify-between gap-3">
                    {reviewImages.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {reviewImages.slice(0, 5).map((url, idx) => (
                          <button
                            key={`${review.id}-img-${idx}`}
                            type="button"
                            onClick={() => setSelectedReviewImage(url)}
                            className="group"
                          >
                            <img
                              src={url}
                              alt={`Review photo ${idx + 1}`}
                              className="h-20 w-20 rounded-lg border border-border object-cover transition-all duration-200 group-hover:scale-105 group-hover:border-primary"
                            />
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div />
                    )}

                    <button
                      type="button"
                      onClick={() => handleToggleLike(review.id)}
                      disabled={likingReviewId === review.id}
                      className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted transition-all disabled:opacity-50 flex-shrink-0"
                    >
                      <Heart
                        className={`h-4 w-4 ${
                          review.liked_by_current_user ? "fill-red-500 text-red-500" : "text-muted-foreground"
                        }`}
                      />
                      <span>{review.likes_count || 0}</span>
                    </button>
                  </div>
                </div>
              );
            })}
            {reviews.filter((r) => {
              if (withImage) {
                const imgs = Array.isArray(r.image_urls) && r.image_urls.length > 0 ? r.image_urls : r.image_url ? [r.image_url] : [];
                if (imgs.length === 0) return false;
              }
              if (starFilter !== null && r.rating !== starFilter) return false;
              return true;
            }).length === 0 && hasActiveFilter && (
              <div className="rounded-2xl border border-dashed border-border p-12 text-center">
                <MessageSquare className="size-10 mx-auto mb-3 text-muted-foreground/40" />
                <p className="text-sm text-muted-foreground">No reviews match the selected filters.</p>
              </div>
            )}
          </div>
        )}
      </main>

      <div className="hidden lg:block">
        <Footer />
      </div>

      {/* Filter bottom sheet */}
      {showFilterSheet && (
        <div className="fixed inset-0 z-[130] flex flex-col justify-end">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => setShowFilterSheet(false)}
          />
          <div className="relative bg-background rounded-t-2xl shadow-2xl animate-sheet-slide-up">
            {/* Sheet header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-border">
              <h3 className="font-bold text-base text-foreground">Filter Reviews</h3>
              <button
                onClick={() => setShowFilterSheet(false)}
                className="size-8 flex items-center justify-center rounded-full hover:bg-muted transition-colors"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Filter options */}
            <div className="px-5 py-4 space-y-1 pb-10">
              {/* All Comments + With Image — side by side pills */}
              <div className="flex items-center gap-2 pb-1">
                <button
                  onClick={() => { setWithImage(false); setStarFilter(null); }}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-full border-2 text-sm font-semibold transition-all duration-200 ${
                    isAllComments
                      ? "bg-primary text-primary-foreground border-primary"
                      : "border-border text-foreground hover:border-primary hover:text-primary"
                  }`}
                >
                  All Comments
                </button>
                <button
                  onClick={() => setWithImage((prev) => !prev)}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-full border-2 text-sm font-semibold transition-all duration-200 ${
                    withImage
                      ? "bg-primary text-primary-foreground border-primary"
                      : "border-border text-foreground hover:border-primary hover:text-primary"
                  }`}
                >
                  <ImageIcon className="size-3.5" />
                  With Image
                </button>
              </div>

              <div className="border-t border-border my-2" />
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide px-4 pb-1">By Star Rating</p>

              {/* Star filters */}
              {[5, 4, 3, 2, 1].map((star) => {
                const count = reviews.filter((r) => {
                  if (r.rating !== star) return false;
                  if (withImage) {
                    const imgs = Array.isArray(r.image_urls) && r.image_urls.length > 0 ? r.image_urls : r.image_url ? [r.image_url] : [];
                    return imgs.length > 0;
                  }
                  return true;
                }).length;
                const active = starFilter === star;
                return (
                  <button
                    key={star}
                    onClick={() => setStarFilter(active ? null : star)}
                    className={`w-full flex items-center justify-between px-4 py-3 rounded-xl transition-all duration-150 ${
                      active ? "bg-primary/10 text-primary font-semibold" : "text-foreground hover:bg-muted"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      {[1,2,3,4,5].map((s) => (
                        <Star
                          key={s}
                          className={`size-4 ${
                            s <= star ? "fill-yellow-400 text-yellow-400" : "fill-gray-200 text-gray-200 dark:fill-gray-700 dark:text-gray-700"
                          }`}
                        />
                      ))}
                      <span className="text-sm ml-0.5">{star} star</span>
                    </span>
                    <span className="text-xs text-muted-foreground">({count})</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Review image lightbox */}
      {selectedReviewImage && (
        <div
          className="fixed inset-0 z-[120] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedReviewImage(null)}
        >
          <button
            type="button"
            onClick={() => setSelectedReviewImage(null)}
            className="absolute top-4 right-4 inline-flex items-center justify-center rounded-full bg-black/50 p-2 text-white hover:bg-black/70 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={selectedReviewImage}
            alt="Full review photo"
            className="max-h-[90vh] max-w-[92vw] rounded-xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
};

export default ProductReviews;
