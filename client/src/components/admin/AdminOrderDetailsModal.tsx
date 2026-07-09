import { useMemo, useState } from "react";
import {
  X,
  User,
  CreditCard,
  MapPin,
  Package,
  Clock,
  Eye,
  Download,
  Type as TypeIcon,
  Image as ImageIcon,
  LayoutTemplate,
} from "lucide-react";
import type { AdminOrderResponse, OrderItemResponse } from "../../services/api";
import {
  getAdminStatusLabel,
  getBackendStatusBadgeClass,
} from "../../lib/orderStatus";
import { useAdminUsers } from "../../hooks/useAdmin";

interface UploadedFontRef {
  name: string;
  source: string;
}

interface AdminOrderDetailsModalProps {
  order: AdminOrderResponse | null;
  isOpen: boolean;
  onClose: () => void;
}

interface ParsedReadyMadeValue {
  id: string;
  value: string;
}

interface ParsedDesignLayer {
  text?: string;
  font?: string;
  premadeFont?: string;
  fontSize?: number;
  fontStyle?: string;
  fontWeight?: string;
  textDecoration?: string;
  textColor?: string;
  designPosition?: string;
  designImage?: string | null;
  hasOwnDesign?: boolean;
  designImageSource?: string | null;
  elementPresetId?: string | null;
  readyMadeTemplateId?: number | null;
  readyMadeValues?: ParsedReadyMadeValue[] | null;
}

interface ParsedDesignTab {
  label?: string;
  id?: string;
  layers?: ParsedDesignLayer[];
}

function parseDesignTabs(payload: Record<string, unknown> | undefined): ParsedDesignTab[] {
  if (!payload || typeof payload !== "object") return [];
  const tabs = (payload as { tabs?: unknown }).tabs;
  return Array.isArray(tabs) ? (tabs as ParsedDesignTab[]) : [];
}

function slugifyFilename(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "") || "design";
}

function getFontFileExtension(dataUrl: string): string {
  const mime = (/^data:([^;]+);base64,/i.exec(dataUrl)?.[1] || "").toLowerCase();
  if (mime.includes("woff2")) return ".woff2";
  if (mime.includes("woff")) return ".woff";
  if (mime.includes("otf") || mime.includes("opentype")) return ".otf";
  return ".ttf";
}

async function downloadDesignImage(url: string, filename: string) {
  try {
    const response = await fetch(url, { mode: "cors" });
    const blob = await response.blob();
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = blobUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(blobUrl);
  } catch {
    window.open(url, "_blank", "noopener,noreferrer");
  }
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
  const [previewItem, setPreviewItem] = useState<OrderItemResponse | null>(null);
  const { data: adminUsers = [] } = useAdminUsers({ enabled: isOpen });

  const customerFonts = useMemo<UploadedFontRef[]>(() => {
    if (!order?.user_id) return [];
    const match = adminUsers.find((u) => String(u.id) === String(order.user_id));
    return match?.uploaded_fonts ?? [];
  }, [adminUsers, order?.user_id]);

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
                      <th className="py-2 text-left">Design</th>
                    </tr>
                  </thead>
                  <tbody>
                    {order.items.map((item) => (
                      <tr key={item.id} className="border-b border-border/60 last:border-b-0">
                        <td className="py-3 pr-3">
                          <div className="flex items-center gap-3">
                            {item.is_personalized && item.design_preview_url ? (
                              <img
                                src={item.design_preview_url}
                                alt={item.design_name || item.product_name}
                                className="w-12 h-12 rounded-lg object-cover border border-border flex-shrink-0 bg-muted-foreground/15"
                              />
                            ) : item.product_image ? (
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
                        <td className="py-3 pr-3 text-foreground font-medium">{formatCurrency(item.line_total)}</td>
                        <td className="py-3">
                          {item.is_personalized && item.design_preview_url ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setPreviewItem(item)}
                                className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-xs font-medium hover:bg-muted transition-colors"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                View
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  downloadDesignImage(
                                    item.design_preview_url,
                                    `${slugifyFilename(item.design_name || item.product_name)}.png`,
                                  )
                                }
                                className="inline-flex items-center justify-center rounded-lg border border-border p-1.5 hover:bg-muted transition-colors"
                                aria-label="Download design"
                                title="Download design"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">-</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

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

      {previewItem && (
        <div
          className="fixed inset-0 !m-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="max-w-6xl w-full max-h-[90vh] bg-card border border-border rounded-2xl shadow-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-border flex-shrink-0">
              <p className="text-sm font-medium text-foreground truncate pr-3">
                {previewItem.design_name || previewItem.product_name}
              </p>
              <button
                onClick={() => setPreviewItem(null)}
                className="p-2 rounded-lg hover:bg-muted transition-colors flex-shrink-0"
                aria-label="Close design preview"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-hidden flex flex-col md:flex-row min-h-0">
              <div className="relative md:w-1/2 flex items-center justify-center bg-muted-foreground/10 p-4 overflow-auto">
                <button
                  type="button"
                  onClick={() =>
                    downloadDesignImage(
                      previewItem.design_preview_url,
                      `${slugifyFilename(previewItem.design_name || previewItem.product_name)}.png`,
                    )
                  }
                  className="absolute top-3 right-3 inline-flex items-center justify-center rounded-lg border border-border bg-card p-2 shadow-md hover:bg-muted transition-colors"
                  aria-label="Download design"
                  title="Download design"
                >
                  <Download className="w-4 h-4" />
                </button>
                <img
                  src={previewItem.design_preview_url}
                  alt={previewItem.design_name || previewItem.product_name}
                  className="max-w-full max-h-[50vh] md:max-h-[70vh] object-contain rounded-lg"
                />
              </div>
              <div className="md:w-1/2 border-t md:border-t-0 md:border-l border-border overflow-y-auto p-4">
                <DesignDetailsPanel item={previewItem} customerFonts={customerFonts} />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
      {children}
    </span>
  );
}

function AssetThumb({ src, name }: { src: string; name: string }) {
  return (
    <div className="flex items-center gap-2">
      <img
        src={src}
        alt={name}
        className="w-14 h-14 rounded-lg object-contain border border-border bg-muted-foreground/15 flex-shrink-0"
      />
      <button
        type="button"
        onClick={() => downloadDesignImage(src, `${slugifyFilename(name)}.png`)}
        className="inline-flex items-center justify-center rounded-lg border border-border p-1.5 hover:bg-muted transition-colors flex-shrink-0"
        aria-label={`Download ${name}`}
        title={`Download ${name}`}
      >
        <Download className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

function DesignDetailsPanel({
  item,
  customerFonts,
}: {
  item: OrderItemResponse;
  customerFonts: UploadedFontRef[];
}) {
  const tabs = parseDesignTabs(item.design_payload);
  const meaningfulTabs = tabs
    .map((tab, tabIndex) => ({
      tab,
      tabIndex,
      layers: (tab.layers || []).filter(
        (layer) => (layer.text && layer.text.trim()) || layer.hasOwnDesign,
      ),
    }))
    .filter(({ layers }) => layers.length > 0);

  if (meaningfulTabs.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No detailed design breakdown available for this item — only the composite preview
        image could be found.
      </p>
    );
  }

  return (
    <div className="space-y-5">
      {meaningfulTabs.map(({ tab, tabIndex, layers }) => (
        <div key={tab.id || tabIndex}>
          {meaningfulTabs.length > 1 && (
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
              {tab.label || tab.id || `Position ${tabIndex + 1}`}
            </h4>
          )}
          <div className="space-y-3">
            {layers.map((layer, layerIndex) => {
              const layerName = `${item.design_name || item.product_name} - layer ${layerIndex + 1}`;

              if (layer.text && layer.text.trim()) {
                const fontName = layer.font || layer.premadeFont || "Inter";
                const customFont = customerFonts.find(
                  (f) => f.name.toLowerCase() === fontName.toLowerCase(),
                );

                return (
                  <div
                    key={layerIndex}
                    className="rounded-lg border border-border p-3 space-y-2"
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <TypeIcon className="w-3.5 h-3.5" />
                      Text
                    </div>
                    <p className="text-sm text-foreground break-words">"{layer.text}"</p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Chip>Font: {fontName}</Chip>
                      {customFont && (
                        <>
                          <Chip>Custom upload</Chip>
                          <button
                            type="button"
                            onClick={() =>
                              downloadDesignImage(
                                customFont.source,
                                `${slugifyFilename(customFont.name)}${getFontFileExtension(customFont.source)}`,
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-border px-1.5 py-0.5 text-[11px] font-medium hover:bg-muted transition-colors"
                            aria-label={`Download font ${customFont.name}`}
                            title={`Download font ${customFont.name}`}
                          >
                            <Download className="w-3 h-3" />
                            Font file
                          </button>
                        </>
                      )}
                      {layer.fontSize != null && <Chip>{layer.fontSize}px</Chip>}
                      {layer.fontWeight === "700" && <Chip>Bold</Chip>}
                      {layer.fontStyle === "italic" && <Chip>Italic</Chip>}
                      {layer.textDecoration === "underline" && <Chip>Underline</Chip>}
                      {layer.textColor && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-border/60"
                            style={{ backgroundColor: layer.textColor }}
                          />
                          {layer.textColor}
                        </span>
                      )}
                    </div>
                  </div>
                );
              }

              if (layer.hasOwnDesign && layer.readyMadeTemplateId) {
                return (
                  <div
                    key={layerIndex}
                    className="rounded-lg border border-border p-3 space-y-2"
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <LayoutTemplate className="w-3.5 h-3.5" />
                      Template #{layer.readyMadeTemplateId}
                    </div>
                    {layer.designImage && <AssetThumb src={layer.designImage} name={layerName} />}
                    {Array.isArray(layer.readyMadeValues) && layer.readyMadeValues.length > 0 && (
                      <div className="space-y-1 pt-1">
                        {layer.readyMadeValues.map((field, fieldIndex) => (
                          <p key={fieldIndex} className="text-xs text-muted-foreground">
                            <span className="text-foreground font-medium">{field.id}:</span> {field.value}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                );
              }

              if (layer.hasOwnDesign && layer.designImageSource === "upload") {
                return (
                  <div
                    key={layerIndex}
                    className="rounded-lg border border-border p-3 space-y-2"
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <ImageIcon className="w-3.5 h-3.5" />
                      Uploaded Image
                    </div>
                    {layer.designImage ? (
                      <AssetThumb src={layer.designImage} name={layerName} />
                    ) : (
                      <p className="text-xs text-muted-foreground">Image unavailable.</p>
                    )}
                  </div>
                );
              }

              if (layer.hasOwnDesign) {
                return (
                  <div
                    key={layerIndex}
                    className="rounded-lg border border-border p-3 space-y-2"
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <ImageIcon className="w-3.5 h-3.5" />
                      Element{layer.elementPresetId ? ` (${layer.elementPresetId})` : ""}
                    </div>
                    {layer.designImage ? (
                      <AssetThumb src={layer.designImage} name={layerName} />
                    ) : (
                      <p className="text-xs text-muted-foreground">Image unavailable.</p>
                    )}
                  </div>
                );
              }

              return null;
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
