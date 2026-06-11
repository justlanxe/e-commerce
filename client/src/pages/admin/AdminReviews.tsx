import React, { useState, useRef } from "react";
import {
  Star,
  Check,
  X,
  MessageSquare,
  Eye,
  Plus,
  ImagePlus,
} from "lucide-react";
import AdminActionButton from "../../components/admin/AdminActionButton";
import { apiService } from "../../services/api";
import AdminReviewDetailModal from "../../components/admin/AdminReviewDetailModal";
import {
  useAdminReviews,
  useAdminAllProducts,
  useAdminApproveReview,
  useAdminRejectReview,
  useAdminDeleteReview,
  useAdminCreateExternalReview,
} from "../../hooks/useAdmin";
import type { Review } from "../../types/admin";
import type { ReviewResponse } from "../../services/api";
import AdminSearchFilterBar from "../../components/admin/AdminSearchFilterBar";
import type { FilterRow } from "../../components/admin/AdminSearchFilterBar";
import AdminPagination from "../../components/admin/AdminPagination";

const RATING_FILTER_OPTIONS = [
  { value: "all", label: "All Ratings" },
  { value: "5", label: "5 Stars" },
  { value: "4", label: "4 Stars" },
  { value: "3", label: "3 Stars" },
  { value: "2", label: "2 Stars" },
  { value: "1", label: "1 Star" },
];

const STATUS_FILTER_OPTIONS = [
  { value: "all", label: "All Status" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Pending / Rejected" },
];

const mapReviewResponseToReview = (r: ReviewResponse): Review => ({
  id: String(r.id),
  userId: r.user,
  userName: r.user_display_name,
  userAvatarUrl: r.user_avatar_url,
  productId: r.product,
  productName: r.product_name,
  orderItemId: null,
  orderNumber: null,
  rating: r.rating as 1 | 2 | 3 | 4 | 5,
  title: r.title || "",
  comment: r.comment,
  imageUrl: r.image_url || "",
  imageUrls: r.image_urls,
  isApproved: r.is_approved,
  showOnLanding: r.show_on_landing,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

export default function AdminReviews() {
  const { data: reviewsData = [], isLoading } = useAdminReviews();
  const reviews = reviewsData.map(mapReviewResponseToReview);
  const { data: products = [] } = useAdminAllProducts();
  const approveReview = useAdminApproveReview();
  const rejectReview = useAdminRejectReview();
  const deleteReview = useAdminDeleteReview();
  const addReview = useAdminCreateExternalReview();

  const [searchQuery, setSearchQuery] = useState("");
  const [filterRating, setFilterRating] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [viewingReview, setViewingReview] = useState<Review | null>(null);
  const [isAddReviewModalOpen, setIsAddReviewModalOpen] = useState(false);
  const [newReviewRating, setNewReviewRating] = useState(5);
  const [newReviewProductName, setNewReviewProductName] = useState("");
  const [newReviewProductSearch, setNewReviewProductSearch] = useState("");
  const [isProductDropdownOpen, setIsProductDropdownOpen] = useState(false);
  const [newReviewUserName, setNewReviewUserName] = useState("");
  const [newReviewTitle, setNewReviewTitle] = useState("");
  const [newReviewComment, setNewReviewComment] = useState("");
  const [newReviewImageUrls, setNewReviewImageUrls] = useState<string[]>([]);
  const [uploadingImages, setUploadingImages] = useState(false);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const itemsPerPage = 10;

  const handleImageFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const slotsLeft = 5 - newReviewImageUrls.length;
    const toUpload = files.slice(0, slotsLeft);
    if (!toUpload.length) return;
    setUploadingImages(true);
    try {
      const results = await Promise.all(toUpload.map((f) => apiService.reviews.uploadImage(f)));
      setNewReviewImageUrls((prev) => [...prev, ...results.map((r) => r.image_url)]);
    } catch (err) {
      console.error("Image upload failed", err);
    } finally {
      setUploadingImages(false);
      if (imageInputRef.current) imageInputRef.current.value = "";
    }
  };

  const filteredProducts = products.filter((p) =>
    p.name.toLowerCase().includes(newReviewProductSearch.toLowerCase())
  );

  const filteredReviews = reviews.filter((review) => {
    const matchesSearch =
      review.userName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      review.productName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      review.comment.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (review.title || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (review.orderNumber || "").toLowerCase().includes(searchQuery.toLowerCase());

    const matchesRating =
      filterRating === "all" || review.rating === Number(filterRating);

    const matchesStatus =
      filterStatus === "all" ||
      (filterStatus === "approved" && review.isApproved) ||
      (filterStatus === "rejected" && !review.isApproved);

    return matchesSearch && matchesRating && matchesStatus;
  });

  const totalPages = Math.ceil(filteredReviews.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedReviews = filteredReviews.slice(startIndex, startIndex + itemsPerPage);

  React.useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, filterRating, filterStatus]);

  const stats = {
    total: reviews.length,
    approved: reviews.filter((r) => r.isApproved).length,
    pending: reviews.filter((r) => !r.isApproved).length,
    avgRating:
      reviews.length > 0
        ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
        : "0.0",
  };

  const renderStars = (rating: number) => (
    <div className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={`w-3.5 h-3.5 ${star <= rating ? "fill-yellow-400 text-yellow-400" : "text-gray-300"}`}
        />
      ))}
    </div>
  );

  const filterRows: FilterRow[] = [
    {
      key: "rating",
      label: "Rating",
      options: RATING_FILTER_OPTIONS,
      value: filterRating,
      onChange: (v) => setFilterRating(v),
      resetValue: "all",
    },
    {
      key: "status",
      label: "Status",
      options: STATUS_FILTER_OPTIONS,
      value: filterStatus,
      onChange: (v) => setFilterStatus(v),
      resetValue: "all",
    },
  ];

  return (
    <div className="space-y-6">
      <section className="bg-card/95 backdrop-blur-md rounded-2xl border border-border/50 shadow-xl overflow-hidden">
        <div className="p-8 border-b border-border/50 bg-gradient-to-r from-primary/5 to-transparent">
          <h2 className="text-2xl font-bold text-foreground flex items-center gap-3">
            <MessageSquare className="w-6 h-6 text-primary" />
            Reviews Management
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            Manage all customer reviews across all orders
          </p>
        </div>

        <div className="p-6 space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-card p-5 rounded-lg border">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Total Reviews</p>
              <div className="flex items-center gap-2 mt-2">
                <MessageSquare className="w-4 h-4 text-muted-foreground" />
                <p className="text-2xl font-bold text-foreground">{stats.total}</p>
              </div>
            </div>
            <div className="bg-card p-5 rounded-lg border">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Avg Rating</p>
              <div className="flex items-center gap-2 mt-2">
                <Star className="w-4 h-4 text-yellow-500" />
                <p className="text-2xl font-bold text-yellow-600 dark:text-yellow-400">{stats.avgRating}</p>
              </div>
            </div>
            <div className="bg-card p-5 rounded-lg border">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Approved</p>
              <div className="flex items-center gap-2 mt-2">
                <Check className="w-4 h-4 text-emerald-500" />
                <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">{stats.approved}</p>
              </div>
            </div>
            <div className="bg-card p-5 rounded-lg border">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Pending</p>
              <div className="flex items-center gap-2 mt-2">
                <X className="w-4 h-4 text-amber-500" />
                <p className={`text-2xl font-bold ${stats.pending > 0 ? "text-amber-600 dark:text-amber-400" : "text-foreground"}`}>{stats.pending}</p>
              </div>
            </div>
          </div>

          <div className="bg-card rounded-xl border overflow-hidden">
            <AdminSearchFilterBar
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              searchPlaceholder="Search user, product, order, comment…"
              filters={filterRows}
              title="All Reviews"
              titleIcon={<MessageSquare className="w-4 h-4 text-primary" />}
              countLabel={`${filteredReviews.length} review${filteredReviews.length !== 1 ? "s" : ""}`}
              trailing={
                <button
                  onClick={() => setIsAddReviewModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Review
                </button>
              }
            />

            {isLoading ? (
              <div className="flex items-center justify-center h-48">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
              </div>
            ) : paginatedReviews.length === 0 ? (
              <div className="h-48 flex flex-col items-center justify-center text-muted-foreground">
                <MessageSquare className="w-10 h-10 mb-2 opacity-40" />
                <p className="text-sm">No reviews found for the selected criteria</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-muted/20 text-[11px] uppercase tracking-wide text-muted-foreground">
                      <th className="px-4 py-3 text-left">User</th>
                      <th className="px-4 py-3 text-left">Product</th>
                      <th className="px-4 py-3 text-left">Rating</th>
                      <th className="px-4 py-3 text-left">Comment</th>
                      <th className="px-4 py-3 text-center">Status</th>
                      <th className="px-4 py-3 text-left">Created</th>
                      <th className="px-4 py-3 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {paginatedReviews.map((review) => (
                      <tr key={review.id} className="hover:bg-muted/30 transition-colors">
                        <td className="px-4 py-3">
                          <div className="font-medium text-foreground text-xs">{review.userName}</div>
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">{review.productName}</td>
                        <td className="px-4 py-3">{renderStars(review.rating)}</td>
                        <td className="px-4 py-3 max-w-[240px]">
                          <div className="text-xs line-clamp-2">
                            {review.title && <span className="font-medium">{review.title}: </span>}
                            {review.comment}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                              review.isApproved
                                ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                                : "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400"
                            }`}
                          >
                            {review.isApproved ? "Approved" : "Pending"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">
                          {new Date(review.createdAt).toLocaleDateString()}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              onClick={() => setViewingReview(review)}
                              className="p-1.5 rounded-lg hover:bg-muted transition-colors"
                              aria-label="View review details"
                            >
                              <Eye className="w-3.5 h-3.5 text-muted-foreground" />
                            </button>
                            {!review.isApproved && (
                              <>
                                <AdminActionButton
                                  variant="approve"
                                  onClick={() => approveReview.mutate(Number(review.id))}
                                  title="Approve review"
                                />
                                <AdminActionButton
                                  variant="reject"
                                  onClick={() => rejectReview.mutate(Number(review.id))}
                                  title="Reject review"
                                />
                              </>
                            )}
                            <AdminActionButton
                              variant="delete"
                              onClick={() => {
                                if (window.confirm("Delete this review?")) {
                                  deleteReview.mutate(Number(review.id));
                                }
                              }}
                              title="Delete review permanently"
                            />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <AdminPagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={filteredReviews.length}
            onPageChange={setCurrentPage}
            itemsPerPage={itemsPerPage}
            noun="reviews"
          />
        </div>
      </section>

      {/* Review Detail Modal */}
      <AdminReviewDetailModal
        isOpen={viewingReview !== null}
        onClose={() => setViewingReview(null)}
        review={viewingReview ? {
          userName: viewingReview.userName,
          userAvatarUrl: viewingReview.userAvatarUrl,
          productName: viewingReview.productName,
          orderNumber: viewingReview.orderNumber,
          rating: viewingReview.rating,
          title: viewingReview.title,
          comment: viewingReview.comment,
          imageUrl: viewingReview.imageUrl,
          imageUrls: viewingReview.imageUrls,
          isApproved: viewingReview.isApproved,
          showOnLanding: viewingReview.showOnLanding,
          createdAt: viewingReview.createdAt,
          updatedAt: viewingReview.updatedAt,
        } : null}
      />

      {/* Add Review Modal */}
      {isAddReviewModalOpen && (
        <div
          className="fixed inset-0 !m-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsAddReviewModalOpen(false);
          }}
        >
          <div
            className="bg-card rounded-2xl border border-border shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-semibold text-foreground">Add Review</h2>

            <div>
              <label className="block text-sm font-medium text-foreground mb-1">Rating</label>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setNewReviewRating(star)}
                    className="p-0.5"
                    aria-label={`${star} star${star > 1 ? 's' : ''}`}
                  >
                    <Star
                      className={`w-6 h-6 ${
                        star <= newReviewRating
                          ? "fill-yellow-400 text-yellow-400"
                          : "text-gray-300"
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div className="relative">
              <label className="block text-sm font-medium text-foreground mb-1">Product</label>
              <input
                type="text"
                value={newReviewProductSearch}
                onChange={(e) => {
                  setNewReviewProductSearch(e.target.value);
                  setIsProductDropdownOpen(true);
                }}
                onFocus={() => setIsProductDropdownOpen(true)}
                placeholder="Search products…"
                className="w-full px-3 py-2 border border-input rounded-lg bg-background text-sm focus:outline-none focus:ring-1 focus:ring-primary"
              />
              {isProductDropdownOpen && (
                <div className="absolute z-10 mt-1 w-full bg-card border border-border rounded-lg shadow-lg max-h-40 overflow-y-auto">
                  {filteredProducts.length === 0 ? (
                    <div className="px-3 py-2 text-sm text-muted-foreground">No products found</div>
                  ) : (
                    filteredProducts.map((product) => (
                      <button
                        key={product.id}
                        type="button"
                        onClick={() => {
                          setNewReviewProductName(product.name);
                          setNewReviewProductSearch(product.name);
                          setIsProductDropdownOpen(false);
                        }}
                        className="w-full text-left px-3 py-2 text-sm hover:bg-muted transition-colors"
                      >
                        {product.name}
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            <div>
              <label htmlFor="review-user-name" className="block text-sm font-medium text-foreground mb-1">User Name</label>
              <input
                id="review-user-name"
                type="text"
                value={newReviewUserName}
                onChange={(e) => setNewReviewUserName(e.target.value)}
                placeholder="e.g. Juan Dela Cruz"
                className="w-full px-3 py-2 border border-input rounded-lg bg-background text-sm focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>

            <div>
              <label htmlFor="review-title" className="block text-sm font-medium text-foreground mb-1">Title (optional)</label>
              <input
                id="review-title"
                type="text"
                value={newReviewTitle}
                onChange={(e) => setNewReviewTitle(e.target.value)}
                placeholder="e.g. Great quality!"
                className="w-full px-3 py-2 border border-input rounded-lg bg-background text-sm focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>

            <div>
              <label htmlFor="review-comment" className="block text-sm font-medium text-foreground mb-1">Comment</label>
              <textarea
                id="review-comment"
                value={newReviewComment}
                onChange={(e) => setNewReviewComment(e.target.value)}
                placeholder="Write your review…"
                rows={3}
                className="w-full px-3 py-2 border border-input rounded-lg bg-background text-sm focus:outline-none focus:ring-1 focus:ring-primary resize-none"
              />
            </div>

            <div>
              <label htmlFor="review-images" className="block text-sm font-medium text-foreground mb-1">
                Images ({newReviewImageUrls.length}/5)
              </label>
              <input
                id="review-images"
                ref={imageInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleImageFilesSelected}
                className="hidden"
              />
              <div className="flex flex-wrap gap-2">
                {newReviewImageUrls.map((url, idx) => (
                  <div key={idx} className="relative w-16 h-16 rounded-lg border border-border overflow-hidden">
                    <img src={url} alt={`Review image ${idx + 1}`} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setNewReviewImageUrls((prev) => prev.filter((_, i) => i !== idx))}
                      className="absolute top-0.5 right-0.5 w-5 h-5 bg-black/60 rounded-full flex items-center justify-center"
                      aria-label="Remove image"
                    >
                      <X className="w-3 h-3 text-white" />
                    </button>
                  </div>
                ))}
                {newReviewImageUrls.length < 5 && (
                  <button
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                    disabled={uploadingImages}
                    className="w-16 h-16 rounded-lg border-2 border-dashed border-border flex items-center justify-center hover:bg-muted transition-colors"
                    aria-label="Add image"
                  >
                    {uploadingImages ? (
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-primary" />
                    ) : (
                      <ImagePlus className="w-5 h-5 text-muted-foreground" />
                    )}
                  </button>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setIsAddReviewModalOpen(false);
                  setNewReviewRating(5);
                  setNewReviewProductName("");
                  setNewReviewProductSearch("");
                  setNewReviewUserName("");
                  setNewReviewTitle("");
                  setNewReviewComment("");
                  setNewReviewImageUrls([]);
                }}
                className="px-4 py-2 text-sm font-medium text-foreground border border-border rounded-lg hover:bg-muted transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!newReviewProductName || !newReviewUserName || !newReviewComment) {
                    return;
                  }
                  await addReview.mutateAsync({
                    rating: newReviewRating,
                    product_name: newReviewProductName,
                    user_name: newReviewUserName,
                    title: newReviewTitle || undefined,
                    comment: newReviewComment,
                    image_urls: newReviewImageUrls.length > 0 ? newReviewImageUrls : undefined,
                  });
                  setIsAddReviewModalOpen(false);
                  setNewReviewRating(5);
                  setNewReviewProductName("");
                  setNewReviewProductSearch("");
                  setNewReviewUserName("");
                  setNewReviewTitle("");
                  setNewReviewComment("");
                  setNewReviewImageUrls([]);
                }}
                className="px-4 py-2 text-sm font-semibold bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
              >
                Submit Review
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
