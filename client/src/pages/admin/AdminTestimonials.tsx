import React, { useState } from "react";
import {
  Star,
  Eye,
  EyeOff,
  Trash2,
  Check,
  X,
  Filter,
  Search,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { Button } from "../../components/ui/button";
import type { Testimonial } from "../../types/admin";

interface AdminTestimonialsProps {
  testimonials: Testimonial[];
  onToggleShowOnLanding: (id: string) => void;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
  onDelete: (id: string) => void;
}

export default function AdminTestimonials({
  testimonials,
  onToggleShowOnLanding,
  onApprove,
  onReject,
  onDelete,
}: AdminTestimonialsProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [filterRating, setFilterRating] = useState<number | "all">("all");
  const [filterStatus, setFilterStatus] = useState<
    "all" | "pending" | "approved" | "rejected"
  >("all");
  const [filterLandingPage, setFilterLandingPage] = useState<
    "all" | "shown" | "hidden"
  >("all");
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 6;

  // Filter testimonials
  const filteredTestimonials = testimonials.filter((testimonial) => {
    const matchesSearch =
      testimonial.customerName
        .toLowerCase()
        .includes(searchQuery.toLowerCase()) ||
      testimonial.comment.toLowerCase().includes(searchQuery.toLowerCase()) ||
      testimonial.title.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesRating =
      filterRating === "all" || testimonial.rating === filterRating;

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

  // Pagination
  const totalPages = Math.ceil(filteredTestimonials.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const paginatedTestimonials = filteredTestimonials.slice(
    startIndex,
    endIndex,
  );

  // Reset page when filters change
  React.useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, filterRating, filterStatus, filterLandingPage]);

  // Calculate stats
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
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-card p-6 rounded-lg border">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Total Reviews</p>
                  <p className="text-2xl font-bold">{stats.total}</p>
                </div>
                <Star className="h-8 w-8 text-yellow-500" />
              </div>
            </div>

            <div className="bg-card p-6 rounded-lg border">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Average Rating</p>
                  <p className="text-2xl font-bold">{stats.avgRating}</p>
                </div>
                <div className="text-2xl">⭐</div>
              </div>
            </div>

            <div className="bg-card p-6 rounded-lg border">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Shown on Landing</p>
                  <p className="text-2xl font-bold">{stats.shown}</p>
                </div>
                <Eye className="h-8 w-8 text-green-500" />
              </div>
            </div>

            <div className="bg-card p-6 rounded-lg border">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Pending Approval</p>
                  <p className="text-2xl font-bold">{stats.pending}</p>
                  {stats.lowRatings > 0 && (
                    <p className="text-sm text-red-600 dark:text-red-400">
                      {stats.lowRatings} low ratings
                    </p>
                  )}
                </div>
                <div className="text-2xl">⏳</div>
              </div>
            </div>
          </div>

          <div className="bg-card rounded-xl border border-border p-6">
            <div className="flex items-center gap-2 mb-4">
              <Filter className="w-4 h-4 text-muted-foreground" />
              <h3 className="font-semibold text-foreground">Filters</h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="lg:col-span-2">
                <label className="block text-sm font-medium text-muted-foreground mb-2">
                  Search
                </label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <input
                    type="text"
                    placeholder="Search by name, title, or comment..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-muted-foreground mb-2">
                  Rating
                </label>
                <select
                  value={filterRating}
                  onChange={(e) =>
                    setFilterRating(
                      e.target.value === "all" ? "all" : Number(e.target.value),
                    )
                  }
                  className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                >
                  <option value="all">All Ratings</option>
                  <option value="5">5 Stars</option>
                  <option value="4">4 Stars</option>
                  <option value="3">3 Stars</option>
                  <option value="2">2 Stars</option>
                  <option value="1">1 Star</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-muted-foreground mb-2">
                  Status
                </label>
                <select
                  value={filterStatus}
                  onChange={(e) =>
                    setFilterStatus(
                      e.target.value as "all" | "pending" | "approved" | "rejected",
                    )
                  }
                  className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                >
                  <option value="all">All Status</option>
                  <option value="pending">Pending</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                </select>
              </div>
            </div>

            <div className="mt-4">
              <label className="block text-sm font-medium text-muted-foreground mb-2">
                Landing Page Visibility
              </label>
              <div className="flex gap-2">
                <Button
                  variant={filterLandingPage === "all" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setFilterLandingPage("all")}
                >
                  All
                </Button>
                <Button
                  variant={filterLandingPage === "shown" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setFilterLandingPage("shown")}
                >
                  <Eye className="w-4 h-4 mr-1" />
                  Shown
                </Button>
                <Button
                  variant={filterLandingPage === "hidden" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setFilterLandingPage("hidden")}
                >
                  <EyeOff className="w-4 h-4 mr-1" />
                  Hidden
                </Button>
              </div>
            </div>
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
                      <p className="text-sm text-muted-foreground">{testimonial.comment}</p>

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
                      {testimonial.status === "pending" && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            className="flex-1 lg:flex-none border-green-500 text-green-600 hover:bg-green-50 dark:hover:bg-green-900/20"
                            onClick={() => onApprove(testimonial.id)}
                          >
                            <Check className="w-4 h-4 mr-1" />
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="flex-1 lg:flex-none border-red-500 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
                            onClick={() => onReject(testimonial.id)}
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
                          onClick={() => onToggleShowOnLanding(testimonial.id)}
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
                        onClick={() => onDelete(testimonial.id)}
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

          {filteredTestimonials.length > 0 && totalPages > 1 && (
            <div className="flex items-center justify-between px-6 py-4 bg-card rounded-xl border border-border">
              <div className="text-sm text-muted-foreground">
                Showing <span className="font-medium text-foreground">{startIndex + 1}</span> to{" "}
                <span className="font-medium text-foreground">
                  {Math.min(endIndex, filteredTestimonials.length)}
                </span>{" "}
                of <span className="font-medium text-foreground">{filteredTestimonials.length}</span>{" "}
                testimonials
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setCurrentPage(currentPage - 1)}
                  disabled={currentPage === 1}
                  className="p-2 rounded-lg border border-input bg-background hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                <div className="flex items-center gap-1">
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => {
                    if (
                      totalPages > 7 &&
                      page > 2 &&
                      page < totalPages - 1 &&
                      Math.abs(currentPage - page) > 1
                    ) {
                      if (page === currentPage - 2 || page === currentPage + 2) {
                        return (
                          <span key={page} className="px-2 text-muted-foreground">
                            ...
                          </span>
                        );
                      }
                      return null;
                    }
                    return (
                      <button
                        key={page}
                        onClick={() => setCurrentPage(page)}
                        className={`min-w-[2.5rem] h-10 px-3 rounded-lg border transition-all ${
                          currentPage === page
                            ? "bg-primary text-primary-foreground border-primary shadow-md"
                            : "bg-background border-input hover:bg-muted"
                        }`}
                      >
                        {page}
                      </button>
                    );
                  })}
                </div>

                <button
                  onClick={() => setCurrentPage(currentPage + 1)}
                  disabled={currentPage === totalPages}
                  className="p-2 rounded-lg border border-input bg-background hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
