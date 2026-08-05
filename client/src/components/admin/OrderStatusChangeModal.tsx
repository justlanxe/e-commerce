import { useEffect, useRef, useState } from "react";
import {
  X,
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  Loader2,
} from "lucide-react";
import {
  BACKEND_ORDER_STATUS_OPTIONS,
  getAdminStatusLabel,
  getBackendStatusBadgeClass,
} from "../../lib/orderStatus";

// ─── Types ──────────────────────────────────────────────────────────────────

export interface OrderStatusChangeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (newStatus: string, adminNotes: string) => Promise<void>;
  orderNumber: string;
  customerName: string;
  currentStatus: string;
  currentAdminNotes: string;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

const DESTRUCTIVE_STATUSES = new Set(["cancelled", "refunded"]);

// "Confirmed" (still awaiting payment) and the destructive cancel/refund
// statuses aren't meant to be picked from this generic status-advance
// dropdown — they're excluded here without touching the shared
// BACKEND_ORDER_STATUS_OPTIONS list, which the orders filter dropdown still
// needs in full.
const SELECTABLE_STATUS_OPTIONS = BACKEND_ORDER_STATUS_OPTIONS.filter(
  (status) => status !== "confirmed" && status !== "cancelled" && status !== "refunded",
);

function getStatusDescription(status: string): string {
  const descriptions: Record<string, string> = {
    pending: "Order placed, awaiting payment from the customer.",
    confirmed:
      "Order placed and awaiting payment — the customer has not paid yet.",
    paid: "Payment verified. Ready to be packed and shipped.",
    processing: "Order is being prepared / packed for shipment.",
    shipped: "Package has been handed off to the courier.",
    delivered: "Customer has received the package.",
    cancelled: "Order has been cancelled. This may require a refund.",
    refunded: "Payment has been returned to the customer.",
  };
  return descriptions[status] || "";
}

// ─── Component ──────────────────────────────────────────────────────────────

export default function OrderStatusChangeModal({
  isOpen,
  onClose,
  onConfirm,
  orderNumber,
  customerName,
  currentStatus,
  currentAdminNotes,
}: OrderStatusChangeModalProps) {
  const [newStatus, setNewStatus] = useState(currentStatus);
  const [adminNotes, setAdminNotes] = useState(currentAdminNotes || "");
  const [isSaving, setIsSaving] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const notesRef = useRef<HTMLTextAreaElement>(null);

  // Reset when modal opens with new order
  useEffect(() => {
    if (isOpen) {
      setNewStatus(currentStatus);
      setAdminNotes(currentAdminNotes || "");
      setIsSaving(false);
      setDropdownOpen(false);
    }
  }, [isOpen, currentStatus, currentAdminNotes]);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setDropdownOpen(false);
      }
    }
    if (dropdownOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [dropdownOpen]);

  if (!isOpen) return null;

  const hasChanged = newStatus !== currentStatus;
  const isDestructive = DESTRUCTIVE_STATUSES.has(newStatus);

  const handleSubmit = async () => {
    if (!hasChanged) return;
    setIsSaving(true);
    try {
      await onConfirm(newStatus, adminNotes);
      onClose();
    } catch {
      // Error is already shown via toast in the parent handler; keep modal open
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 !m-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-card border border-border rounded-2xl shadow-2xl overflow-hidden animate-in fade-in-0 zoom-in-95 duration-200">
        {/* Header */}
        <div className="px-6 py-4 border-b border-border flex items-center justify-between bg-gradient-to-r from-primary/5 to-transparent">
          <div>
            <h2 className="text-lg font-bold text-foreground">
              Update Order Status
            </h2>
            <p className="text-sm text-muted-foreground mt-0.5">
              {orderNumber} &middot; {customerName}
            </p>
          </div>
          <button
            onClick={onClose}
            disabled={isSaving}
            className="p-2 rounded-lg hover:bg-muted transition-colors disabled:opacity-50"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-5 space-y-5">
          {/* Status transition visual */}
          <div className="flex items-center gap-3">
            {/* From */}
            <div className="flex-1 rounded-xl border border-border bg-muted/20 p-3 text-center">
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1.5">
                Current
              </p>
              <span
                className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${getBackendStatusBadgeClass(currentStatus)}`}
              >
                {getAdminStatusLabel(currentStatus)}
              </span>
            </div>

            <ArrowRight className="w-5 h-5 text-muted-foreground shrink-0" />

            {/* To */}
            <div
              className={`flex-1 rounded-xl border p-3 text-center transition-colors ${
                hasChanged
                  ? isDestructive
                    ? "border-red-300 dark:border-red-800 bg-red-50/50 dark:bg-red-950/20"
                    : "border-primary/30 bg-primary/5"
                  : "border-border bg-muted/20"
              }`}
            >
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1.5">
                New Status
              </p>
              {/* Custom dropdown */}
              <div className="relative inline-block" ref={dropdownRef}>
                <button
                  type="button"
                  onClick={() => setDropdownOpen((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${getBackendStatusBadgeClass(newStatus)}`}
                >
                  {getAdminStatusLabel(newStatus)}
                  <ChevronDown className="w-3 h-3" />
                </button>

                {dropdownOpen && (
                  <div className="absolute z-20 top-full mt-1 left-1/2 -translate-x-1/2 w-56 bg-card border border-border rounded-xl shadow-xl overflow-hidden">
                    {SELECTABLE_STATUS_OPTIONS.map((status) => {
                      const isActive = status === newStatus;
                      const isCurrent = status === currentStatus;
                      return (
                        <button
                          key={status}
                          type="button"
                          onClick={() => {
                            setNewStatus(status);
                            setDropdownOpen(false);
                          }}
                          className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between transition-colors ${
                            isActive
                              ? "bg-primary/10 text-primary font-semibold"
                              : "hover:bg-muted/50 text-foreground"
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <span
                              className={`w-2 h-2 rounded-full ${getBackendStatusBadgeClass(status).split(" ")[0]}`}
                            />
                            {getAdminStatusLabel(status)}
                          </span>
                          {isCurrent && (
                            <span className="text-[10px] text-muted-foreground">
                              current
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Status description */}
          {hasChanged && (
            <div
              className={`rounded-lg px-3.5 py-2.5 text-xs leading-relaxed ${
                isDestructive
                  ? "bg-red-50 dark:bg-red-950/20 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-900"
                  : "bg-muted/30 text-muted-foreground border border-border"
              }`}
            >
              {isDestructive && (
                <span className="inline-flex items-center gap-1 font-semibold mb-0.5">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Caution:
                </span>
              )}{" "}
              {getStatusDescription(newStatus)}
            </div>
          )}

          {/* Admin notes */}
          <div>
            <label className="block text-xs font-medium text-foreground mb-1.5">
              Admin Notes{" "}
              <span className="text-muted-foreground font-normal">
                (optional)
              </span>
            </label>
            <textarea
              ref={notesRef}
              value={adminNotes}
              onChange={(e) => setAdminNotes(e.target.value)}
              rows={3}
              placeholder="Add internal notes about this status change…"
              className="w-full px-3 py-2 text-sm border border-input rounded-lg bg-background focus:border-primary focus:ring-1 focus:ring-primary/20 transition-colors resize-none"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-border bg-muted/10 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="px-4 py-2 text-sm font-medium rounded-lg border border-input bg-background hover:bg-muted/50 transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!hasChanged || isSaving}
            className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 ${
              isDestructive
                ? "bg-red-600 hover:bg-red-700 text-white"
                : "bg-primary hover:bg-primary/90 text-primary-foreground"
            }`}
          >
            {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {isSaving
              ? "Updating…"
              : isDestructive
                ? `Confirm ${getAdminStatusLabel(newStatus)}`
                : "Update Status"}
          </button>
        </div>
      </div>
    </div>
  );
}
