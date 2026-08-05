import { useEffect, useState } from "react";
import { X, Truck, Loader2, AlertTriangle } from "lucide-react";
import { COURIER_OPTIONS } from "../../services/api";
import type {
  CourierCode,
  DeliveryBookingPayload,
  DeliveryResponse,
} from "../../services/api";

// ─── Types ──────────────────────────────────────────────────────────────────

export interface BookDeliveryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (payload: DeliveryBookingPayload) => Promise<void>;
  orderNumber: string;
  customerName: string;
  /** Existing booking, when the admin is correcting rather than creating one. */
  existingDelivery?: DeliveryResponse | null;
}

// ─── Component ──────────────────────────────────────────────────────────────

export default function BookDeliveryModal({
  isOpen,
  onClose,
  onConfirm,
  orderNumber,
  customerName,
  existingDelivery,
}: BookDeliveryModalProps) {
  const [courier, setCourier] = useState<CourierCode>("lalamove");
  const [courierOtherName, setCourierOtherName] = useState("");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [bookingReference, setBookingReference] = useState("");
  const [trackingUrl, setTrackingUrl] = useState("");
  const [feeAmount, setFeeAmount] = useState("");
  const [estimatedDate, setEstimatedDate] = useState("");
  const [notes, setNotes] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isEditing = !!existingDelivery;

  // Re-seed from the existing booking each time the modal opens, so reopening
  // after a correction never shows a stale draft from the previous order.
  useEffect(() => {
    if (!isOpen) return;
    setCourier((existingDelivery?.courier as CourierCode) || "lalamove");
    setCourierOtherName(existingDelivery?.courier_other_name || "");
    setTrackingNumber(existingDelivery?.tracking_number || "");
    setBookingReference(existingDelivery?.booking_reference || "");
    setTrackingUrl(existingDelivery?.tracking_url || "");
    setFeeAmount(
      existingDelivery?.fee_amount !== null &&
        existingDelivery?.fee_amount !== undefined
        ? String(existingDelivery.fee_amount)
        : "",
    );
    setEstimatedDate(existingDelivery?.estimated_delivery_date || "");
    setNotes(existingDelivery?.notes || "");
    setError(null);
  }, [isOpen, existingDelivery]);

  if (!isOpen) {
    return null;
  }

  const handleSubmit = async () => {
    if (courier === "other" && !courierOtherName.trim()) {
      setError("Enter the courier name when choosing 'Other'.");
      return;
    }

    setIsSaving(true);
    setError(null);
    try {
      await onConfirm({
        courier,
        courier_other_name: courier === "other" ? courierOtherName.trim() : "",
        tracking_number: trackingNumber.trim(),
        booking_reference: bookingReference.trim(),
        tracking_url: trackingUrl.trim(),
        fee_amount: feeAmount.trim() === "" ? null : feeAmount.trim(),
        estimated_delivery_date: estimatedDate || null,
        notes: notes.trim(),
      });
      onClose();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to save the booking.";
      setError(message);
    } finally {
      setIsSaving(false);
    }
  };

  const fieldClass =
    "w-full px-3 py-2 rounded-lg border border-input bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40";
  const labelClass =
    "block text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1.5";

  return (
    <div className="fixed inset-0 !m-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto bg-card border border-border rounded-2xl shadow-2xl">
        <div className="sticky top-0 z-10 bg-card/95 backdrop-blur-md border-b border-border px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-primary/10">
              <Truck className="w-4 h-4 text-primary" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-foreground">
                {isEditing ? "Update Delivery Booking" : "Book Delivery"}
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                {orderNumber} &middot; {customerName}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-muted transition-colors"
            aria-label="Close"
          >
            <X className="w-4 h-4 text-muted-foreground" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-4">
          <p className="text-xs text-muted-foreground leading-relaxed bg-muted/40 rounded-lg p-3">
            Book the courier in their own app first, then record the details here.
            Saving marks this order as <strong className="text-foreground">Shipped</strong> and
            shows the tracking info to the customer.
          </p>

          <div>
            <label className={labelClass} htmlFor="bd-courier">
              Courier
            </label>
            <select
              id="bd-courier"
              value={courier}
              onChange={(e) => setCourier(e.target.value as CourierCode)}
              className={fieldClass}
            >
              {COURIER_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          {courier === "other" && (
            <div>
              <label className={labelClass} htmlFor="bd-courier-other">
                Courier name
              </label>
              <input
                id="bd-courier-other"
                type="text"
                value={courierOtherName}
                onChange={(e) => setCourierOtherName(e.target.value)}
                placeholder="e.g. Toktok"
                className={fieldClass}
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass} htmlFor="bd-tracking">
                Tracking number
              </label>
              <input
                id="bd-tracking"
                type="text"
                value={trackingNumber}
                onChange={(e) => setTrackingNumber(e.target.value)}
                placeholder="e.g. LM-88213"
                className={fieldClass}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="bd-reference">
                Booking reference
              </label>
              <input
                id="bd-reference"
                type="text"
                value={bookingReference}
                onChange={(e) => setBookingReference(e.target.value)}
                placeholder="Optional"
                className={fieldClass}
              />
            </div>
          </div>

          <div>
            <label className={labelClass} htmlFor="bd-url">
              Tracking link
            </label>
            <input
              id="bd-url"
              type="url"
              value={trackingUrl}
              onChange={(e) => setTrackingUrl(e.target.value)}
              placeholder="https://..."
              className={fieldClass}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass} htmlFor="bd-fee">
                Delivery fee (₱)
              </label>
              <input
                id="bd-fee"
                type="number"
                min="0"
                step="0.01"
                value={feeAmount}
                onChange={(e) => setFeeAmount(e.target.value)}
                placeholder="0.00"
                className={fieldClass}
              />
              <p className="text-[11px] text-muted-foreground mt-1 leading-relaxed">
                Paid by the customer to the rider on arrival. Not charged by us and
                not added to the order total.
              </p>
            </div>
            <div>
              <label className={labelClass} htmlFor="bd-eta">
                Estimated arrival
              </label>
              <input
                id="bd-eta"
                type="date"
                value={estimatedDate}
                onChange={(e) => setEstimatedDate(e.target.value)}
                className={fieldClass}
              />
            </div>
          </div>

          <div>
            <label className={labelClass} htmlFor="bd-notes">
              Notes for the customer
            </label>
            <textarea
              id="bd-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              placeholder="Optional"
              className={`${fieldClass} resize-none`}
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 text-xs text-red-600 bg-red-50 dark:bg-red-900/20 rounded-lg p-3">
              <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </div>

        <div className="sticky bottom-0 bg-card/95 backdrop-blur-md border-t border-border px-6 py-4 flex items-center justify-end gap-2">
          <button
            onClick={onClose}
            disabled={isSaving}
            className="px-4 h-10 rounded-lg border border-input text-sm font-medium text-foreground hover:bg-muted transition-colors disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={isSaving}
            className="px-4 h-10 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:brightness-95 transition-all disabled:opacity-60 inline-flex items-center gap-2"
          >
            {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
            {isSaving
              ? "Saving..."
              : isEditing
                ? "Update booking"
                : "Book & mark shipped"}
          </button>
        </div>
      </div>
    </div>
  );
}
