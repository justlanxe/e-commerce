import { ChevronLeft, ChevronRight, MoreHorizontal } from "lucide-react";

// ─── Types ──────────────────────────────────────────────────────────────────

export interface AdminPaginationProps {
  /** Current 1-indexed page */
  currentPage: number;
  /** Total number of pages */
  totalPages: number;
  /** Total number of items (before pagination) */
  totalItems: number;
  /** Called when the page changes */
  onPageChange: (page: number) => void;
  /** Items per page — used only for the "Showing x–y" label */
  itemsPerPage: number;
  /** Noun shown in the label, e.g. "products", "orders" */
  noun?: string;
  /**
   * Render variant:
   * - `"full"` (default) — Previous / page numbers / Next, with ellipsis
   * - `"compact"` — ‹ 1 / 5 ›  (good for inline table footers)
   */
  variant?: "full" | "compact";
}

// ─── Helpers ────────────────────────────────────────────────────────────────

/** Returns the visible page numbers with `null` representing an ellipsis gap. */
function getPageNumbers(
  currentPage: number,
  totalPages: number,
): (number | null)[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const pages: (number | null)[] = [1];

  if (currentPage > 3) {
    pages.push(null);
  }

  const rangeStart = Math.max(2, currentPage - 1);
  const rangeEnd = Math.min(totalPages - 1, currentPage + 1);

  for (let i = rangeStart; i <= rangeEnd; i++) {
    pages.push(i);
  }

  if (currentPage < totalPages - 2) {
    pages.push(null);
  }

  pages.push(totalPages);

  return pages;
}

// ─── Component ──────────────────────────────────────────────────────────────

export default function AdminPagination({
  currentPage,
  totalPages,
  totalItems,
  onPageChange,
  itemsPerPage,
  noun = "items",
  variant = "full",
}: AdminPaginationProps) {
  if (totalPages <= 1) return null;

  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const start = (safePage - 1) * itemsPerPage + 1;
  const end = Math.min(safePage * itemsPerPage, totalItems);

  // ── Compact variant ─────────────────────────────────────────────────────
  if (variant === "compact") {
    return (
      <div className="px-4 py-2 border-t bg-muted/10 flex items-center justify-between text-xs shrink-0">
        <p className="text-muted-foreground">
          {start}–{end} of {totalItems} {noun}
        </p>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
            className="p-1.5 rounded-md border border-input hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <span className="px-2 text-muted-foreground font-medium">
            {safePage} / {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(safePage + 1)}
            className="p-1.5 rounded-md border border-input hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  // ── Full variant ────────────────────────────────────────────────────────
  const pages = getPageNumbers(safePage, totalPages);

  return (
    <div className="flex items-center justify-between px-4 py-3 border-t text-sm text-muted-foreground">
      <span>
        Showing {start}–{end} of {totalItems} {noun}
      </span>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onPageChange(safePage - 1)}
          disabled={safePage <= 1}
          className="flex items-center gap-1.5 px-3 py-2 text-sm border border-input rounded-lg hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
          Previous
        </button>

        <div className="flex items-center gap-1">
          {pages.map((page, idx) =>
            page === null ? (
              <span
                key={`ellipsis-${idx}`}
                className="px-2 text-muted-foreground"
              >
                <MoreHorizontal className="w-4 h-4" />
              </span>
            ) : (
              <button
                key={page}
                type="button"
                onClick={() => onPageChange(page)}
                className={`min-w-[2.25rem] h-9 px-2.5 rounded-lg border text-sm transition-all ${
                  safePage === page
                    ? "bg-primary text-primary-foreground border-primary shadow-md font-medium"
                    : "bg-background border-input hover:bg-muted"
                }`}
              >
                {page}
              </button>
            ),
          )}
        </div>

        <button
          type="button"
          onClick={() => onPageChange(safePage + 1)}
          disabled={safePage >= totalPages}
          className="flex items-center gap-1.5 px-3 py-2 text-sm border border-input rounded-lg hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          Next
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
