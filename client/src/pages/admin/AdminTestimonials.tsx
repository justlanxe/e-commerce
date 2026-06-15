import React, { useState, useMemo } from "react";
import {
  Star,
  Eye,
  EyeOff,
  Trash2,
  Check,
  X,
  Clock,
  MessageSquare,
} from "lucide-react";
import { Button } from "../../components/ui/button";
import {
  useAdminReviews,
  useAdminApproveReview,
  useAdminRejectReview,
  useAdminDeleteReview,
  useAdminToggleLandingReview,
} from "../../hooks/useAdmin";
import AdminReviewDetailModal from "../../components/admin/AdminReviewDetailModal";
import AdminSearchFilterBar from "../../components/admin/AdminSearchFilterBar";
import type { FilterRow } from "../../components/admin/AdminSearchFilterBar";
import AdminPagination from "../../components/admin/AdminPagination";
import type { ReviewResponse } from "../../services/api";

export default function AdminTestimonials() {
  const { data: reviewsData = [] } = useAdminReviews();
  const reviews = reviewsData as ReviewResponse[];
  const approveReview = useAdminApproveReview();
  const rejectReview = useAdminRejectReview();
  const deleteReview = useAdminDeleteReview();
  const toggleLandingReview = useAdminToggleLandingReview();

  const testimonials = useMemo(() =>
    reviews.map((r) => ({
      id: String(r.id),
      customerName: r.user_display_name,
      customerEmail: `User #${r.user}`,
      customerAvatar: r.user_avatar_url || undefined,
      rating: r.rating,
      title: r.title || "Customer Review",
      comment: r.comment,
      productId: r.product ? String(r.product) : undefined,
      productName: r.product_name,
      imageUrl: r.image_url || undefined,
      imageUrls: Array.isArray(r.image_urls) && r.image_urls.length ? r.image_urls : undefined,
      isApproved: r.is_approved,
      showOnLandingPage: Boolean(r.show_on_landing),
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      status: r.is_approved ? "approved" : "pending",
    })),
    [reviews],
  );

  const [searchQuery, setSearchQuery] = useState("");
  const [filterRating, setFilterRating] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [filterLandingPage, setFilterLandingPage] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [viewingTestimonial, setViewingTestimonial] = useState<{
    customerName: string;
    customerAvatar?: string;
    productName?: string;
    rating: number;
    title?: string;
    comment: string;
    imageUrl?: string;
    imageUrls?: string[];
    isApproved: boolean;
    showOnLandingPage: boolean;
    createdAt: string;
    updatedAt: string;
  } | null>(null);
  const itemsPerPage = 6;

  const filteredTestimonials = testimonials.filter((testimonial) => {
    const matchesSearch =
      testimonial.customerName
        .toLowerCase()
        .includes(searchQuery.toLowerCase()) ||
      testimonial.comment.toLowerCase().includes(searchQuery.toLowerCase()) ||
      testimonial.title.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesRating =
      filterRating === "all" || testimonial.rating === Number(filterRating);

    const matchesStatus =
      filterStatus === "all" || testimonial.status === filterStatus;

    const matchesLandingPage =
      filterLandingPage === "all" ||
      (filterLandingPage === "shown" && testimonial.showOnLandingPage) ||
      (filterLandingPage === "hidden" && !testimonial.showOnLandingPage);

    return (
      matchesSearch && matchesRating && matchesStatus && matchesLandingPage
    );
  });

  const totalPages = Math.ceil(filteredTestimonials.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const paginatedTestimonials = filteredTestimonials.slice(startIndex, endIndex);

  React.useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, filterRating, filterStatus, filterLandingPage]);

  const stats = {
    total: testimonials.length,
    pending: testimonials.filter((t) => t.status === "pending").length,
    approved: testimonials.filter((t) => t.status === "approved").length,
    shown: testimonials.filter((t) => t.showOnLandingPage).length,
    avgRating: (
      testimonials.reduce((sum, t) => sum + t.rating, 0) / testimonials.length
    ).toFixed(1),
    lowRatings: testimonials.filter((t) => t.rating <= 2).length,
  };

  const renderStars = (rating: number) => {
    return (
      <div className="flex gap-0.5">
        {[1, 2, 3, 4, 5].map((star) => (
          <Star
            key={star}
            className={`w-4 h-4 ${
              star <= rating
                ? "fill-yellow-400 text-yellow-400"
                : "text-gray-300"
            }`}
          />
        ))}
      </div>
    );
  };

  const getRatingColor = (rating: number) => {
    if (rating >= 4) return "text-green-600 dark:text-green-400";
    if (rating === 3) return "text-yellow-600 dark:text-yellow-400";
    return "text-red-600 dark:text-red-400";
  };

  return (
    <div className="space-y-6">
      <section className="bg-card/95 backdrop-blur-md rounded-2xl border border-border/50 shadow-xl overflow-hidden">
        <div className="p-8 border-b border-border/50 bg-gradient-to-r from-primary/5 to-transparent">
          <h2 className="text-2xl font-bold text-foreground flex items-center gap-3">
            <Star className="w-6 h-6 text-primary" />
            Testimonials Management
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            Review and manage customer testimonials for your landing page
          </p>
        </div>

        <div className="p-6 space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-card p-5 rounded-lg border">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Total Testimonials</p>
              <div className="flex items-center gap-2 mt-2">
                <MessageSquare className="w-4 h-4 text-muted-foreground" />
                <p className="text-2xl font-bold text-foreground">{stats.total}</p>
              </div>
            </div>
            <div className="bg-card p-5 rounded-lg border">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Average Rating</p>
              <div className="flex items-center gap-2 mt-2">
                <Star className="w-4 h-4 text-yellow-500" />
                <p className="text-2xl font-bold text-yellow-600 dark:text-yellow-400">{stats.avgRating}</p>
              </div>
            </div>
            <div className="bg-card p-5 rounded-lg border">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Shown on Landing</p>
              <div className="flex items-center gap-2 mt-2">
                <Eye className="w-4 h-4 text-emerald-500" />
                <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">{stats.shown}</p>
              </div>
            </div>
            <div className="bg-card p-5 rounded-lg border">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Pending Approval</p>
              <div className="flex items-center gap-2 mt-2">
                <Clock className="w-4 h-4 text-amber-500" />
                <p className={`text-2xl font-bold ${stats.pending > 0 ? "text-amber-600 dark:text-amber-400" : "text-foreground"}`}>{stats.pending}</p>
              </div>
              {stats.lowRatings > 0 && (
                <p className="text-xs text-red-600 dark:text-red-400 mt-1">
                  {stats.lowRatings} low ratings
                </p>
              )}
            </div>
          </div>

          <div className="bg-card rounded-xl border border-border overflow-hidden">
            <AdminSearchFilterBar
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              searchPlaceholder="Search by name, title, or comment…"
              title="All Testimonials"
              titleIcon={<Star className="w-4 h-4 text-primary" />}
              countLabel={`${filteredTestimonials.length} testimonial${filteredTestimonials.length !== 1 ? "s" : ""}`}
              filters={[
                {
                  key: "rating",
                  label: "Rating",
                  options: [
                    { value: "all", label: "All Ratings" },
                    { value: "5", label: "5 Stars" },
                    { value: "4", label: "4 Stars" },
                    { value: "3", label: "3 Stars" },
                    { value: "2", label: "2 Stars" },
                    { value: "1", label: "1 Star" },
                  ],
                  value: filterRating,
                  onChange: (v) => setFilterRating(v),
                  resetValue: "all",
                },
                {
                  key: "status",
                  label: "Status",
                  options: [
                    { value: "all", label: "All Status" },
                    { value: "pending", label: "Pending" },
                    { value: "approved", label: "Approved" },
                    { value: "rejected", label: "Rejected" },
                  ],
                  value: filterStatus,
                  onChange: (v) => setFilterStatus(v),
                  resetValue: "all",
                },
                {
                  key: "landing",
                  label: "Landing",
                  options: [
                    { value: "all", label: "All" },
                    { value: "shown", label: "Shown" },
                    { value: "hidden", label: "Hidden" },
                  ],
                  value: filterLandingPage,
                  onChange: (v) => setFilterLandingPage(v),
                  resetValue: "all",
                },
              ] satisfies FilterRow[]}
            />
          </div>

          <div className="space-y-4">
            {filteredTestimonials.length === 0 ? (
              <div className="bg-card rounded-xl border border-border p-12 text-center">
                <p className="text-muted-foreground">No testimonials found</p>
              </div>
            ) : (
              paginatedTestimonials.map((testimonial) => (
                <div
                  key={testimonial.id}
                  className={`bg-card rounded-xl border transition-all ${
                    testimonial.showOnLandingPage
                      ? "border-green-500/50 shadow-md"
                      : "border-border"
                  } p-6`}
                >
                  <div className="flex flex-col lg:flex-row gap-6">
                    <div className="flex items-start gap-4 lg:w-64 flex-shrink-0">
                      {testimonial.customerAvatar ? (
                        <img
                          src={testimonial.customerAvatar}
                          alt={testimonial.customerName}
                          className="w-12 h-12 rounded-full object-cover"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
                          <span className="text-lg font-semibold text-primary">
                            {testimonial.customerName.charAt(0)}
                          </span>
                        </div>
                      )}
                      <div>
                        <h3 className="font-semibold text-foreground">{testimonial.customerName}</h3>
                        <p className="text-xs text-muted-foreground">{testimonial.customerEmail}</p>
                        <p className="text-xs text-muted-foreground mt-1">
                          {new Date(testimonial.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                    </div>

                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        {renderStars(testimonial.rating)}
                        <span className={`text-sm font-semibold ${getRatingColor(testimonial.rating)}`}>
                          {testimonial.rating}.0
                        </span>
                        {testimonial.productName && (
                          <span className="text-xs text-muted-foreground px-2 py-1 bg-muted rounded-full">
                            {testimonial.productName}
                          </span>
                        )}
                      </div>
                      <h4 className="font-semibold text-foreground mb-2">{testimonial.title}</h4>
                      <p className="text-sm text-muted-foreground line-clamp-3">{testimonial.comment}</p>

                      {(testimonial.imageUrls?.length || testimonial.imageUrl) && (
                        <div className="flex items-center gap-2 mt-2">
                          {(testimonial.imageUrls || (testimonial.imageUrl ? [testimonial.imageUrl] : [])).slice(0, 4).map((url: string, idx: number) => (
                            <div key={idx} className="w-10 h-10 rounded border border-border overflow-hidden bg-muted flex-shrink-0">
                              <img src={url} alt={`Photo ${idx + 1}`} className="w-full h-full object-cover" loading="lazy" />
                            </div>
                          ))}
                          {(testimonial.imageUrls?.length || 0) > 4 && (
                            <span className="text-xs text-muted-foreground">+{(testimonial.imageUrls?.length || 0) - 4}</span>
                          )}
                        </div>
                      )}

                      <div className="flex items-center gap-2 mt-3">
                        <span
                          className={`text-xs px-2 py-1 rounded-full ${
                            testimonial.status === "pending"
                              ? "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400"
                              : testimonial.status === "approved"
                                ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                                : "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
                          }`}
                        >
                          {testimonial.status.toUpperCase()}
                        </span>
                        {testimonial.showOnLandingPage && (
                          <span className="text-xs px-2 py-1 rounded-full bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 flex items-center gap-1">
                            <Eye className="w-3 h-3" />
                            Shown on Landing
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex lg:flex-col gap-2 flex-wrap lg:w-40">
                      <Button
                        size="sm"
                        variant="outline"
                        className="flex-1 lg:flex-none"
                        onClick={() => setViewingTestimonial(testimonial)}
                      >
                        <Eye className="w-4 h-4 mr-1" />
                        View
                      </Button>
                      {testimonial.status === "pending" && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            className="flex-1 lg:flex-none border-green-500 text-green-600 hover:bg-green-50 dark:hover:bg-green-900/20"
                            onClick={() => approveReview.mutate(Number(testimonial.id))}
                          >
                            <Check className="w-4 h-4 mr-1" />
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="flex-1 lg:flex-none border-red-500 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
                            onClick={() => rejectReview.mutate(Number(testimonial.id))}
                          >
                            <X className="w-4 h-4 mr-1" />
                            Reject
                          </Button>
                        </>
                      )}
                      {testimonial.status === "approved" && (
                        <Button
                          size="sm"
                          variant={testimonial.showOnLandingPage ? "default" : "outline"}
                          className="flex-1 lg:flex-none"
                          onClick={() => toggleLandingReview.mutate(Number(testimonial.id))}
                        >
                          {testimonial.showOnLandingPage ? (
                            <>
                              <EyeOff className="w-4 h-4 mr-1" />
                              Hide
                            </>
                          ) : (
                            <>
                              <Eye className="w-4 h-4 mr-1" />
                              Show
                            </>
                          )}
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        className="flex-1 lg:flex-none border-red-500 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
                        onClick={() => {
                          if (window.confirm("Delete this testimonial?")) {
                            deleteReview.mutate(Number(testimonial.id));
                          }
                        }}
                      >
                        <Trash2 className="w-4 h-4 mr-1" />
                        Delete
                      </Button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          <AdminPagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={filteredTestimonials.length}
            onPageChange={setCurrentPage}
            itemsPerPage={itemsPerPage}
            noun="testimonials"
          />
        </div>
      </section>

      <AdminReviewDetailModal
        isOpen={viewingTestimonial !== null}
        onClose={() => setViewingTestimonial(null)}
        review={
          viewingTestimonial
            ? {
                userName: viewingTestimonial.customerName,
                userAvatarUrl: viewingTestimonial.customerAvatar,
                productName: viewingTestimonial.productName,
                orderNumber: null,
                rating: viewingTestimonial.rating,
                title: viewingTestimonial.title,
                comment: viewingTestimonial.comment,
                imageUrl: viewingTestimonial.imageUrl,
                imageUrls: viewingTestimonial.imageUrls,
                isApproved: viewingTestimonial.isApproved,
                showOnLanding: viewingTestimonial.showOnLandingPage,
                createdAt: viewingTestimonial.createdAt,
                updatedAt: viewingTestimonial.updatedAt,
              }
            : null
        }
      />
    </div>
  );
}
