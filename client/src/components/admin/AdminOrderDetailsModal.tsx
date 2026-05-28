import { X, User, CreditCard, MapPin, Package, Clock } from "lucide-react";
import type { AdminOrderResponse } from "../../services/api";
import {
  getAdminStatusLabel,
  getBackendStatusBadgeClass,
} from "../../lib/orderStatus";

interface AdminOrderDetailsModalProps {
  order: AdminOrderResponse | null;
  isOpen: boolean;
  onClose: () => void;
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    maximumFractionDigits: 2,
  }).format(value || 0);
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) {
    return "-";
  }

  return new Date(value).toLocaleString();
}

function formatPaymentMethod(value: string): string {
  if (!value || value.trim().length === 0) {
    return "Not specified";
  }

  return value
    .split(/[_\s-]+/)
    .map((segment) =>
      segment.length > 0
        ? segment.charAt(0).toUpperCase() + segment.slice(1).toLowerCase()
        : segment,
    )
    .join(" ");
}

export default function AdminOrderDetailsModal({
  order,
  isOpen,
  onClose,
}: AdminOrderDetailsModalProps) {
  if (!isOpen || !order) {
    return null;
  }

  return (
    <div className="fixed inset-0 !m-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-5xl max-h-[92vh] overflow-y-auto bg-card border border-border rounded-2xl shadow-2xl">
        <div className="sticky top-0 z-10 bg-card/95 backdrop-blur-md border-b border-border px-6 py-4 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-foreground">Order Details</h2>
            <p className="text-sm text-muted-foreground mt-1">{order.order_number}</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-muted transition-colors"
            aria-label="Close order details"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
            <div className="bg-muted/30 border border-border rounded-xl p-4">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Status</p>
              <span
                className={`inline-flex mt-2 rounded-full px-2.5 py-1 text-xs font-medium ${getBackendStatusBadgeClass(
                  order.status,
                )}`}
              >
                {getAdminStatusLabel(order.status)}
              </span>
            </div>
            <div className="bg-muted/30 border border-border rounded-xl p-4">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Subtotal</p>
              <p className="text-lg font-semibold mt-1">{formatCurrency(order.subtotal)}</p>
            </div>
            <div className="bg-muted/30 border border-border rounded-xl p-4">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Shipping</p>
              <p className="text-lg font-semibold mt-1">{formatCurrency(order.shipping_cost)}</p>
            </div>
            <div className="bg-muted/30 border border-border rounded-xl p-4">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Total</p>
              <p className="text-lg font-semibold mt-1">{formatCurrency(order.total)}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="border border-border rounded-xl p-4 space-y-3">
              <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <User className="w-4 h-4" />
                Customer
              </h3>
              <div className="space-y-2 text-sm">
                <p><span className="text-muted-foreground">Name:</span> {order.user_name || order.shipping_recipient_name || "-"}</p>
                <p><span className="text-muted-foreground">Email:</span> {order.user_email || "-"}</p>
                <p><span className="text-muted-foreground">Phone:</span> {order.shipping_phone || "-"}</p>
              </div>
            </section>

            <section className="border border-border rounded-xl p-4 space-y-3">
              <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <CreditCard className="w-4 h-4" />
                Payment
              </h3>
              <div className="space-y-2 text-sm">
                <p><span className="text-muted-foreground">Method:</span> {formatPaymentMethod(order.payment_method)}</p>
                <p><span className="text-muted-foreground">Paid At:</span> {formatDateTime(order.paid_at)}</p>
              </div>
            </section>

            <section className="border border-border rounded-xl p-4 space-y-3 lg:col-span-2">
              <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <MapPin className="w-4 h-4" />
                Shipping Address
              </h3>
              <p className="text-sm text-foreground">{order.shipping_full_address || "-"}</p>
              <p className="text-xs text-muted-foreground">
                Recipient: {order.shipping_recipient_name || "-"} | Country: {order.shipping_country || "-"}
              </p>
              {order.shipping_latitude != null && order.shipping_longitude != null && (
                <div className="space-y-1.5">
                  <p className="text-xs text-muted-foreground">
                    📍 {Number(order.shipping_latitude).toFixed(6)}, {Number(order.shipping_longitude).toFixed(6)}
                  </p>
                  <div className="rounded-xl overflow-hidden border border-border" style={{ height: 220 }}>
                    <iframe
                      title="Delivery pin location"
                      src={`https://www.openstreetmap.org/export/embed.html?bbox=${Number(order.shipping_longitude) - 0.004},${Number(order.shipping_latitude) - 0.003},${Number(order.shipping_longitude) + 0.004},${Number(order.shipping_latitude) + 0.003}&layer=mapnik&marker=${Number(order.shipping_latitude)},${Number(order.shipping_longitude)}`}
                      style={{ width: "100%", height: "100%", border: 0 }}
                      loading="lazy"
                    />
                  </div>
                </div>
              )}
            </section>
          </div>

          <section className="border border-border rounded-xl p-4">
            <h3 className="text-sm font-semibold text-foreground flex items-center gap-2 mb-3">
              <Package className="w-4 h-4" />
              Order Items ({order.items.length})
            </h3>

            {order.items.length === 0 ? (
              <p className="text-sm text-muted-foreground">No order items found.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground text-xs uppercase tracking-wide">
                      <th className="py-2 text-left">Product</th>
                      <th className="py-2 text-left">Variant</th>
                      <th className="py-2 text-left">Qty</th>
                      <th className="py-2 text-left">Unit</th>
                      <th className="py-2 text-left">Line Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {order.items.map((item) => (
                      <tr key={item.id} className="border-b border-border/60 last:border-b-0">
                        <td className="py-3 pr-3">
                          <div className="flex items-center gap-3">
                            {item.product_image ? (
                              <img
                                src={item.product_image}
                                alt={item.product_name}
                                className="w-12 h-12 rounded-lg object-cover border border-border flex-shrink-0 bg-muted"
                              />
                            ) : (
                              <div className="w-12 h-12 rounded-lg border border-border flex-shrink-0 bg-muted flex items-center justify-center">
                                <Package className="w-5 h-5 text-muted-foreground" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="font-medium text-foreground">{item.product_name}</div>
                              {item.is_personalized && (
                                <div className="text-xs text-amber-600 dark:text-amber-400">Personalized</div>
                              )}
                              {item.is_preorder && (
                                <div className="text-xs text-amber-700 dark:text-amber-300 mt-1">
                                  Pre-order {item.preorder_queue_position ? `• Queue #${item.preorder_queue_position}` : ""}
                                </div>
                              )}
                              {item.is_preorder && item.preorder_message && (
                                <div className="text-xs text-muted-foreground mt-1">
                                  {item.preorder_message}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 pr-3 text-muted-foreground">{item.variant_info || "Default"}</td>
                        <td className="py-3 pr-3 text-foreground">{item.quantity}</td>
                        <td className="py-3 pr-3 text-foreground">{formatCurrency(item.unit_price)}</td>
                        <td className="py-3 text-foreground font-medium">{formatCurrency(item.line_total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="border border-border rounded-xl p-4">
              <h3 className="text-sm font-semibold text-foreground mb-2">Customer Notes</h3>
              <p className="text-sm text-foreground whitespace-pre-wrap">
                {order.customer_notes?.trim() ? order.customer_notes : "No customer notes."}
              </p>
            </section>

            <section className="border border-border rounded-xl p-4">
              <h3 className="text-sm font-semibold text-foreground mb-2">Admin Notes</h3>
              <p className="text-sm text-foreground whitespace-pre-wrap">
                {order.admin_notes?.trim() ? order.admin_notes : "No admin notes."}
              </p>
            </section>
          </div>

          <section className="border border-border rounded-xl p-4">
            <h3 className="text-sm font-semibold text-foreground flex items-center gap-2 mb-3">
              <Clock className="w-4 h-4" />
              Timeline
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
              <div className="bg-muted/20 rounded-lg p-3">
                <p className="text-xs text-muted-foreground">Created</p>
                <p className="mt-1 text-foreground">{formatDateTime(order.created_at)}</p>
              </div>
              <div className="bg-muted/20 rounded-lg p-3">
                <p className="text-xs text-muted-foreground">Paid</p>
                <p className="mt-1 text-foreground">{formatDateTime(order.paid_at)}</p>
              </div>
              <div className="bg-muted/20 rounded-lg p-3">
                <p className="text-xs text-muted-foreground">Shipped</p>
                <p className="mt-1 text-foreground">{formatDateTime(order.shipped_at)}</p>
              </div>
              <div className="bg-muted/20 rounded-lg p-3">
                <p className="text-xs text-muted-foreground">Delivered</p>
                <p className="mt-1 text-foreground">{formatDateTime(order.delivered_at)}</p>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
