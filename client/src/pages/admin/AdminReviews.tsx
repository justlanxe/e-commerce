import React, { useState } from "react";
import {
  Star,
  Trash2,
  Check,
  X,
  MessageSquare,
  Eye,
} from "lucide-react";
import AdminReviewDetailModal from "../../components/admin/AdminReviewDetailModal";
import type { Review } from "../../types/admin";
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
  isLoading?: boolean;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
  onDelete: (id: string) => void;
}

export default function AdminReviews({
  reviews,
  isLoading = false,
  onApprove,
  onReject,
  onDelete,
}: AdminReviewsProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [filterRating, setFilterRating] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [viewingReview, setViewingReview] = useState<Review | null>(null);
  const itemsPerPage = 10;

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
    </div>
  );
}
