import { useState } from "react";
import {
  X,
  Star,
  User,
  Package,
  ShoppingBag,
  Calendar,
  Eye,
  ChevronLeft,
  ChevronRight,
  ImageIcon,
} from "lucide-react";

interface AdminReviewDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  review: {
    userName: string;
    userAvatarUrl?: string;
    productName?: string;
    orderNumber?: string | null;
    rating: number;
    title?: string;
    comment: string;
    imageUrl?: string;
    imageUrls?: string[];
    isApproved: boolean;
    showOnLanding?: boolean;
    createdAt: string;
    updatedAt?: string;
  } | null;
}

export default function AdminReviewDetailModal({
  isOpen,
  onClose,
  review,
}: AdminReviewDetailModalProps) {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  if (!isOpen || !review) return null;

  const allImages = review.imageUrls?.length
    ? review.imageUrls
    : review.imageUrl
      ? [review.imageUrl]
      : [];

  const renderStars = (rating: number) => (
    <div className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={`w-5 h-5 ${star <= rating ? "fill-yellow-400 text-yellow-400" : "text-gray-300 dark:text-gray-600"}`}
        />
      ))}
    </div>
  );

  const openLightbox = (index: number) => setLightboxIndex(index);
  const closeLightbox = () => setLightboxIndex(null);

  const goPrev = () => {
    if (lightboxIndex !== null && allImages.length > 0) {
      setLightboxIndex((lightboxIndex - 1 + allImages.length) % allImages.length);
    }
  };

  const goNext = () => {
    if (lightboxIndex !== null && allImages.length > 0) {
      setLightboxIndex((lightboxIndex + 1) % allImages.length);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 !m-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
        onClick={onClose}
      >
        <div
          className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-card border border-border rounded-2xl shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="sticky top-0 z-10 bg-card/95 backdrop-blur-md border-b border-border px-6 py-4 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
                <Eye className="w-5 h-5 text-primary" />
                Review Details
              </h2>
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-muted transition-colors"
              aria-label="Close review details"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-6 space-y-5">
            {/* User + Meta info */}
            <div className="flex items-start gap-4">
              {review.userAvatarUrl ? (
                <img
                  src={review.userAvatarUrl}
                  alt={review.userName}
                  className="w-12 h-12 rounded-full object-cover flex-shrink-0 border border-border"
                />
              ) : (
                <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                  <User className="w-5 h-5 text-primary" />
                </div>
              )}
              <div className="flex-1 min-w-0">
                <h3 className="font-semibold text-foreground">{review.userName}</h3>
                <div className="flex items-center gap-2 mt-1">
                  {renderStars(review.rating)}
                  <span className="text-sm font-medium text-muted-foreground">
                    {review.rating}/5
                  </span>
                </div>
              </div>
              <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                <span
                  className={`text-xs px-2.5 py-1 rounded-full font-medium ${
                    review.isApproved
                      ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                      : "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400"
                  }`}
                >
                  {review.isApproved ? "Approved" : "Pending"}
                </span>
                {review.showOnLanding && (
                  <span className="text-xs px-2.5 py-1 rounded-full bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 flex items-center gap-1">
                    <Eye className="w-3 h-3" />
                    Landing
                  </span>
                )}
              </div>
            </div>

            {/* Product + Order info */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {review.productName && (
                <div className="flex items-center gap-2.5 bg-muted/30 border border-border rounded-lg px-3.5 py-2.5">
                  <Package className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Product</p>
                    <p className="text-sm font-medium text-foreground truncate">{review.productName}</p>
                  </div>
                </div>
              )}
              {review.orderNumber && (
                <div className="flex items-center gap-2.5 bg-muted/30 border border-border rounded-lg px-3.5 py-2.5">
                  <ShoppingBag className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Order</p>
                    <p className="text-sm font-mono font-medium text-foreground">{review.orderNumber}</p>
                  </div>
                </div>
              )}
            </div>

            {/* Review Title */}
            {review.title && (
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground mb-1">Title</p>
                <p className="text-base font-semibold text-foreground">{review.title}</p>
              </div>
            )}

            {/* Full Comment */}
            <div>
              <p className="text-xs uppercase tracking-wide text-muted-foreground mb-1.5">Review Message</p>
              <div className="bg-muted/20 border border-border rounded-lg p-4">
                <p className="text-sm text-foreground whitespace-pre-wrap leading-relaxed">
                  {review.comment}
                </p>
              </div>
            </div>

            {/* Review Images */}
            {allImages.length > 0 && (
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground mb-2 flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5" />
                  Review Photos ({allImages.length})
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {allImages.map((url, index) => (
                    <button
                      key={index}
                      type="button"
                      onClick={() => openLightbox(index)}
                      className="relative group rounded-lg overflow-hidden border border-border aspect-square bg-muted cursor-pointer hover:ring-2 hover:ring-primary/50 transition-all"
                    >
                      <img
                        src={url}
                        alt={`Review photo ${index + 1}`}
                        className="w-full h-full object-cover"
                        loading="lazy"
                      />
                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-center justify-center">
                        <Eye className="w-5 h-5 text-white opacity-0 group-hover:opacity-100 transition-opacity drop-shadow-lg" />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Dates */}
            <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-border text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" />
                Submitted {new Date(review.createdAt).toLocaleString()}
              </span>
              {review.updatedAt && review.updatedAt !== review.createdAt && (
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" />
                  Updated {new Date(review.updatedAt).toLocaleString()}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Image Lightbox */}
      {lightboxIndex !== null && allImages.length > 0 && (
        <div
          className="fixed inset-0 !m-0 z-[60] bg-black/90 backdrop-blur-md flex items-center justify-center p-4"
          onClick={closeLightbox}
        >
          <button
            onClick={closeLightbox}
            className="absolute top-4 right-4 p-2 rounded-lg bg-white/10 hover:bg-white/20 transition-colors text-white"
            aria-label="Close lightbox"
          >
            <X className="w-5 h-5" />
          </button>

          {allImages.length > 1 && (
            <>
              <button
                onClick={(e) => { e.stopPropagation(); goPrev(); }}
                className="absolute left-4 p-2 rounded-lg bg-white/10 hover:bg-white/20 transition-colors text-white"
                aria-label="Previous image"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); goNext(); }}
                className="absolute right-4 p-2 rounded-lg bg-white/10 hover:bg-white/20 transition-colors text-white"
                aria-label="Next image"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            </>
          )}

          <div onClick={(e) => e.stopPropagation()} className="max-w-4xl max-h-[85vh]">
            <img
              src={allImages[lightboxIndex]}
              alt={`Review photo ${lightboxIndex + 1}`}
              className="max-w-full max-h-[85vh] object-contain rounded-lg"
            />
            {allImages.length > 1 && (
              <p className="text-center text-white/70 text-sm mt-2">
                {lightboxIndex + 1} / {allImages.length}
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
}
