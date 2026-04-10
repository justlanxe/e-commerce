import React, { useState } from "react";
import {
  Star,
  Trash2,
  Check,
  X,
  Filter,
  Search,
  ChevronLeft,
  ChevronRight,
  MessageSquare,
} from "lucide-react";
import type { Review } from "../../types/admin";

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
  const [filterRating, setFilterRating] = useState<number | "all">("all");
  const [filterStatus, setFilterStatus] = useState<"all" | "approved" | "rejected">("all");
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  const filteredReviews = reviews.filter((review) => {
    const matchesSearch =
      review.userName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      review.productName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      review.comment.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (review.title || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (review.orderNumber || "").toLowerCase().includes(searchQuery.toLowerCase());

    const matchesRating =
      filterRating === "all" || review.rating === filterRating;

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

          <div className="bg-card rounded-xl border p-4">
            <div className="flex items-center gap-2 mb-3">
              <Filter className="w-4 h-4 text-muted-foreground" />
              <span className="font-semibold text-sm text-foreground">Filters</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search user, product, order, comment..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 text-sm border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>
              <select
                value={filterRating}
                onChange={(e) =>
                  setFilterRating(e.target.value === "all" ? "all" : Number(e.target.value))
                }
                className="w-full px-3 py-2 text-sm border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="all">All Ratings</option>
                {[5, 4, 3, 2, 1].map((r) => (
                  <option key={r} value={r}>
                    {r} Star{r !== 1 ? "s" : ""}
                  </option>
                ))}
              </select>
              <select
                value={filterStatus}
                onChange={(e) =>
                  setFilterStatus(e.target.value as "all" | "approved" | "rejected")
                }
                className="w-full px-3 py-2 text-sm border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="all">All Status</option>
                <option value="approved">Approved</option>
                <option value="rejected">Pending / Rejected</option>
              </select>
            </div>
          </div>

          <div className="bg-card rounded-xl border overflow-hidden">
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
                      <tr className="border-b bg-muted/40 text-muted-foreground text-xs uppercase tracking-wide">
                        <th className="px-4 py-3 text-left">Customer</th>
                        <th className="px-4 py-3 text-left">Product</th>
                        <th className="px-4 py-3 text-left">Order</th>
                        <th className="px-4 py-3 text-left">Rating</th>
                        <th className="px-4 py-3 text-left">Review</th>
                        <th className="px-4 py-3 text-left">Status</th>
                        <th className="px-4 py-3 text-left">Date</th>
                        <th className="px-4 py-3 text-left">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {paginatedReviews.map((review) => (
                        <tr key={review.id} className="hover:bg-muted/30 transition-colors">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                                <span className="text-xs font-semibold text-primary">
                                  {review.userName.charAt(0).toUpperCase()}
                                </span>
                              </div>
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
                              <span className="text-muted-foreground text-xs">â€”</span>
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

                {totalPages > 1 && (
                  <div className="flex items-center justify-between px-4 py-3 border-t text-sm text-muted-foreground">
                    <span>
                      Showing {startIndex + 1}â€“{Math.min(startIndex + itemsPerPage, filteredReviews.length)} of{" "}
                      {filteredReviews.length}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => setCurrentPage((p) => p - 1)}
                        disabled={currentPage === 1}
                        className="p-1.5 rounded border border-input bg-background hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                        <button
                          key={page}
                          onClick={() => setCurrentPage(page)}
                          className={`min-w-[2rem] h-8 px-2 rounded border transition-colors ${
                            currentPage === page
                              ? "bg-primary text-primary-foreground border-primary"
                              : "bg-background border-input hover:bg-muted"
                          }`}
                        >
                          {page}
                        </button>
                      ))}
                      <button
                        onClick={() => setCurrentPage((p) => p + 1)}
                        disabled={currentPage === totalPages}
                        className="p-1.5 rounded border border-input bg-background hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
