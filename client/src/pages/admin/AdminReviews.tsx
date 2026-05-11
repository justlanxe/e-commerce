import React, { useState, useRef } from "react";
import {
  Star,
  Trash2,
  Check,
  X,
  MessageSquare,
  Eye,
  Plus,
  ImagePlus,
} from "lucide-react";
import { apiService } from "../../services/api";
import AdminReviewDetailModal from "../../components/admin/AdminReviewDetailModal";
import type { Product, Review } from "../../types/admin";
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

interface AdminReviewsProps {
  reviews: Review[];
  products?: Product[];
  isLoading?: boolean;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
  onDelete: (id: string) => void;
  onAddReview?: (data: {
    rating: number;
    productName: string;
    userName: string;
    title?: string;
    comment: string;
    imageUrls?: string[];
  }) => void;
}

export default function AdminReviews({
  reviews,
  products = [],
  isLoading = false,
  onApprove,
  onReject,
  onDelete,
  onAddReview,
}: AdminReviewsProps) {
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
            {[
              { label: "Total Reviews", value: stats.total, icon: <MessageSquare className="h-7 w-7 text-blue-500" /> },
              { label: "Avg Rating", value: stats.avgRating, icon: <Star className="h-7 w-7 text-yellow-500" /> },
              { label: "Approved", value: stats.approved, icon: <Check className="h-7 w-7 text-green-500" /> },
              { label: "Pending", value: stats.pending, icon: <X className="h-7 w-7 text-red-500" /> },
            ].map(({ label, value, icon }) => (
              <div key={label} className="bg-card p-5 rounded-lg border flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">{label}</p>
                  <p className="text-2xl font-bold">{value}</p>
                </div>
                {icon}
              </div>
            ))}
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
                  type="button"
                  onClick={() => setIsAddReviewModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Review
                </button>
              }
            />

            {isLoading ? (
              <div className="flex items-center justify-center h-48">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
              </div>
            ) : filteredReviews.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-48 text-muted-foreground">
                <MessageSquare className="w-10 h-10 mb-2 opacity-40" />
                <p className="text-sm">No reviews found</p>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b bg-muted/20 text-[11px] uppercase tracking-wide text-muted-foreground">
                        <th className="px-4 py-3 text-left font-medium">Customer</th>
                        <th className="px-4 py-3 text-left font-medium">Product</th>
                        <th className="px-4 py-3 text-left font-medium">Order</th>
                        <th className="px-4 py-3 text-left font-medium">Rating</th>
                        <th className="px-4 py-3 text-left font-medium">Review</th>
                        <th className="px-4 py-3 text-left font-medium">Status</th>
                        <th className="px-4 py-3 text-left font-medium">Date</th>
                        <th className="px-4 py-3 text-left font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {paginatedReviews.map((review) => (
                        <tr key={review.id} className="hover:bg-muted/30 transition-colors">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              {review.userAvatarUrl ? (
                                <img
                                  src={review.userAvatarUrl}
                                  alt={review.userName}
                                  className="w-8 h-8 rounded-full object-cover flex-shrink-0 border border-border"
                                />
                              ) : (
                                <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                                  <span className="text-xs font-semibold text-primary">
                                    {review.userName.charAt(0).toUpperCase()}
                                  </span>
                                </div>
                              )}
                              <span className="font-medium text-foreground truncate max-w-[120px]">
                                {review.userName}
                              </span>
                            </div>
                          </td>

                          <td className="px-4 py-3">
                            <span className="text-foreground truncate max-w-[130px] block">
                              {review.productName}
                            </span>
                          </td>

                          <td className="px-4 py-3">
                            {review.orderNumber ? (
                              <span className="font-mono text-xs bg-muted px-2 py-1 rounded text-foreground">
                                {review.orderNumber}
                              </span>
                            ) : (
                              <span className="text-muted-foreground text-xs">—</span>
                            )}
                          </td>

                          <td className="px-4 py-3">
                            <div className="flex flex-col gap-0.5">
                              {renderStars(review.rating)}
                              <span className="text-xs text-muted-foreground">{review.rating}/5</span>
                            </div>
                          </td>

                          <td className="px-4 py-3 max-w-[220px]">
                            {review.title && (
                              <p className="font-medium text-foreground text-xs mb-0.5 truncate">
                                {review.title}
                              </p>
                            )}
                            <p className="text-muted-foreground text-xs line-clamp-2">
                              {review.comment}
                            </p>
                            {(review.imageUrls?.length || review.imageUrl) && (
                              <span className="inline-flex items-center gap-1 mt-1 text-[10px] text-muted-foreground">
                                <Eye className="w-3 h-3" />
                                {review.imageUrls?.length || 1} photo{(review.imageUrls?.length || 1) > 1 ? "s" : ""}
                              </span>
                            )}
                          </td>

                          <td className="px-4 py-3">
                            <span
                              className={`text-xs px-2 py-1 rounded-full font-medium ${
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
                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => setViewingReview(review)}
                                className="p-1.5 rounded-lg text-primary hover:bg-primary/10 transition-colors"
                                title="View Details"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                              {!review.isApproved ? (
                                <button
                                  onClick={() => onApprove(review.id)}
                                  className="p-1.5 rounded-lg text-green-600 hover:bg-green-50 dark:hover:bg-green-900/20 transition-colors"
                                  title="Approve"
                                >
                                  <Check className="w-4 h-4" />
                                </button>
                              ) : (
                                <button
                                  onClick={() => onReject(review.id)}
                                  className="p-1.5 rounded-lg text-yellow-600 hover:bg-yellow-50 dark:hover:bg-yellow-900/20 transition-colors"
                                  title="Reject"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              )}
                              <button
                                onClick={() => onDelete(review.id)}
                                className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                                title="Delete"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <AdminPagination
                  currentPage={currentPage}
                  totalPages={totalPages}
                  totalItems={filteredReviews.length}
                  onPageChange={setCurrentPage}
                  itemsPerPage={itemsPerPage}
                  noun="reviews"
                />
              </>
            )}
          </div>
        </div>
      </section>

      <AdminReviewDetailModal
        isOpen={viewingReview !== null}
        onClose={() => setViewingReview(null)}
        review={
          viewingReview
            ? {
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
              }
            : null
        }
      />

      {/* Add Review Modal */}
      {isAddReviewModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-card rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-border/50 bg-gradient-to-r from-primary/5 to-transparent">
              <div>
                <h3 className="text-lg font-bold text-foreground">Add External Review</h3>
                <p className="text-xs text-muted-foreground mt-0.5">From Lazada / Shopee</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsAddReviewModalOpen(false);
                  setNewReviewRating(5);
                  setNewReviewProductName("");
                  setNewReviewProductSearch("");
                  setIsProductDropdownOpen(false);
                  setNewReviewUserName("");
                  setNewReviewTitle("");
                  setNewReviewComment("");
                  setNewReviewImageUrls([]);
                }}
                className="p-2 rounded-full hover:bg-muted transition-colors"
              >
                <X className="h-4 w-4 text-muted-foreground" />
              </button>
            </div>

            {/* Body */}
            <div className="px-6 py-5 space-y-5 max-h-[70vh] overflow-y-auto">
              {/* Rating */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">Rating</label>
                <div className="flex gap-1 items-center">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setNewReviewRating(star)}
                      className="p-0.5 rounded transition-transform hover:scale-110"
                    >
                      <Star
                        className={`w-7 h-7 transition-colors ${star <= newReviewRating ? "fill-yellow-400 text-yellow-400" : "text-gray-300 dark:text-gray-600"}`}
                      />
                    </button>
                  ))}
                  <span className="ml-2 text-sm font-medium text-muted-foreground">{newReviewRating}/5</span>
                </div>
              </div>

              {/* Two-column row */}
              <div className="grid grid-cols-2 gap-4">
                {/* Reviewer Name */}
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1.5">Reviewer Name</label>
                  <div className="relative">
                    <input
                      type="text"
                      value={newReviewUserName}
                      onChange={(e) => setNewReviewUserName(e.target.value)}
                      className="w-full pl-10 pr-3 py-2.5 border border-border rounded-lg text-sm bg-muted/30 focus:bg-background focus:ring-2 focus:ring-primary/20 focus:border-primary/50 outline-none transition-all"
                      placeholder="e.g. Juan Dela Cruz"
                    />
                    <div className="absolute left-3 top-1/2 -translate-y-1/2">
                      {newReviewUserName ? (
                        <div className="w-5 h-5 rounded-full bg-primary/15 flex items-center justify-center">
                          <span className="text-[10px] font-bold text-primary">
                            {newReviewUserName.charAt(0).toUpperCase()}
                          </span>
                        </div>
                      ) : (
                        <div className="w-5 h-5 rounded-full bg-muted flex items-center justify-center">
                          <span className="text-[10px] text-muted-foreground">?</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Product Name */}
                <div className="relative">
                  <label className="block text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1.5">Product</label>
                  <button
                    type="button"
                    onClick={() => setIsProductDropdownOpen(!isProductDropdownOpen)}
                    className="w-full px-3 py-2.5 border border-border rounded-lg text-sm bg-muted/30 text-left flex items-center justify-between gap-2 hover:bg-muted/50 transition-all"
                  >
                    <span className={newReviewProductName ? "text-foreground truncate" : "text-muted-foreground truncate"}>
                      {newReviewProductName || "Select product"}
                    </span>
                    <svg className={`w-4 h-4 text-muted-foreground flex-shrink-0 transition-transform ${isProductDropdownOpen ? "rotate-180" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                  </button>
                  {isProductDropdownOpen && (
                    <div className="absolute z-10 mt-1 w-full bg-card border border-border rounded-lg shadow-lg overflow-hidden">
                      <div className="p-2 border-b border-border">
                        <input
                          type="text"
                          value={newReviewProductSearch}
                          onChange={(e) => setNewReviewProductSearch(e.target.value)}
                          className="w-full px-2.5 py-1.5 border border-border rounded-md text-xs bg-muted/30 focus:bg-background focus:ring-1 focus:ring-primary/20 outline-none"
                          placeholder="Search products..."
                          autoFocus
                        />
                      </div>
                      <div className="max-h-40 overflow-y-auto">
                        {filteredProducts.length === 0 ? (
                          <p className="px-3 py-2 text-xs text-muted-foreground">No products found</p>
                        ) : (
                          filteredProducts.map((product) => (
                            <button
                              key={product.id}
                              type="button"
                              onClick={() => {
                                setNewReviewProductName(product.name);
                                setIsProductDropdownOpen(false);
                                setNewReviewProductSearch("");
                              }}
                              className={`w-full px-3 py-2 text-left text-xs hover:bg-muted/50 transition-colors flex items-center gap-2 ${
                                newReviewProductName === product.name ? "bg-primary/5 text-primary font-medium" : "text-foreground"
                              }`}
                            >
                              {product.image && (
                                <img src={product.image} alt="" className="w-6 h-6 rounded object-cover flex-shrink-0 border border-border" />
                              )}
                              <span className="truncate">{product.name}</span>
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Title */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1.5">
                  Title <span className="font-normal normal-case text-muted-foreground/60">(optional)</span>
                </label>
                <input
                  type="text"
                  value={newReviewTitle}
                  onChange={(e) => setNewReviewTitle(e.target.value)}
                  className="w-full px-3 py-2.5 border border-border rounded-lg text-sm bg-muted/30 focus:bg-background focus:ring-2 focus:ring-primary/20 focus:border-primary/50 outline-none transition-all"
                  placeholder="e.g. Great quality product!"
                />
              </div>

              {/* Comment */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1.5">Comment</label>
                <textarea
                  value={newReviewComment}
                  onChange={(e) => setNewReviewComment(e.target.value)}
                  className="w-full px-3 py-2.5 border border-border rounded-lg text-sm bg-muted/30 focus:bg-background focus:ring-2 focus:ring-primary/20 focus:border-primary/50 outline-none transition-all min-h-[90px] resize-none"
                  placeholder="Paste the customer review here..."
                />
              </div>

              {/* Images */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1.5">
                  Images <span className="font-normal normal-case text-muted-foreground/60">(optional, up to 5)</span>
                </label>
                {newReviewImageUrls.length > 0 && (
                  <div className="flex flex-wrap gap-2 mb-2">
                    {newReviewImageUrls.map((url, i) => (
                      <div key={i} className="relative group">
                        <img
                          src={url}
                          alt={`Review image ${i + 1}`}
                          className="w-16 h-16 rounded-lg object-cover border border-border"
                        />
                        <button
                          type="button"
                          onClick={() => setNewReviewImageUrls((prev) => prev.filter((_, j) => j !== i))}
                          className="absolute -top-1.5 -right-1.5 bg-red-500 text-white rounded-full w-4 h-4 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={handleImageFilesSelected}
                />
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  disabled={uploadingImages || newReviewImageUrls.length >= 5}
                  className="inline-flex items-center gap-1.5 px-3 py-2 border border-dashed border-border rounded-lg text-xs text-muted-foreground hover:border-primary hover:text-primary transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {uploadingImages ? (
                    <><div className="w-3 h-3 border border-current border-t-transparent rounded-full animate-spin" /><span>Uploading...</span></>
                  ) : (
                    <><ImagePlus className="w-3.5 h-3.5" /><span>{newReviewImageUrls.length >= 5 ? "Max 5 images reached" : "Add Images"}</span></>
                  )}
                </button>
              </div>

            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-border/50 bg-muted/20">
              <button
                type="button"
                onClick={() => {
                  setIsAddReviewModalOpen(false);
                  setNewReviewRating(5);
                  setNewReviewProductName("");
                  setNewReviewProductSearch("");
                  setIsProductDropdownOpen(false);
                  setNewReviewUserName("");
                  setNewReviewTitle("");
                  setNewReviewComment("");
                  setNewReviewImageUrls([]);
                }}
                className="px-4 py-2 text-sm font-medium text-foreground hover:bg-muted rounded-lg border border-border transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (onAddReview && newReviewProductName && newReviewUserName && newReviewComment) {
                    onAddReview({
                      rating: newReviewRating,
                      productName: newReviewProductName,
                      userName: newReviewUserName,
                      title: newReviewTitle || undefined,
                      comment: newReviewComment,
                      imageUrls: newReviewImageUrls.length > 0 ? newReviewImageUrls : undefined,
                    });
                    setIsAddReviewModalOpen(false);
                    setNewReviewRating(5);
                    setNewReviewProductName("");
                    setNewReviewProductSearch("");
                    setIsProductDropdownOpen(false);
                    setNewReviewUserName("");
                    setNewReviewTitle("");
                    setNewReviewComment("");
                    setNewReviewImageUrls([]);
                  }
                }}
                disabled={!newReviewProductName || !newReviewUserName || !newReviewComment}
                className="px-5 py-2 text-sm font-medium text-primary-foreground bg-primary hover:bg-primary/90 rounded-lg shadow-sm transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none"
              >
                Add Review
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
