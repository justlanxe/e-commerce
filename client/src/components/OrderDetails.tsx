import React, { useState, useRef, useEffect, useMemo } from "react";
import { MapContainer, TileLayer, Marker, Polyline, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  X,
  MapPin,
  Truck,
  Clock,
  Phone,
  Package,
  CheckCircle,
  ChevronRight,
  CreditCard,
  Star,
  XCircle,
} from "lucide-react";
import type { OrderResponse, OrderItemResponse } from "../services/api";
import ReviewModal from "./ReviewModal";
import { apiService } from "../services/api";
import { useToast } from "../context/ToastContext";
import {
  getBackendStatusLabel,
  getTabStatusFromBackend,
  isOrderPayable,
} from "../lib/orderStatus";

const CUBAO: [number, number] = [14.6197, 121.049];

function interpolateRoute(t: number, points: [number, number][]): [number, number] {
  if (points.length < 2) return points[0] ?? CUBAO;
  const total = points.length - 1;
  const idx = Math.min(Math.floor(t * total), total - 1);
  const frac = t * total - idx;
  const a = points[idx], b = points[idx + 1];
  return [a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac];
}

function FitBoundsToRoute({ points }: { points: [number, number][] }) {
  const map = useMap();
  useEffect(() => {
    if (points.length < 2) return;
    const bounds = L.latLngBounds(points);
    map.fitBounds(bounds, { padding: [60, 60] });
  }, [map]);
  return null;
}

function DeliveryMap({ lat, lng }: { lat: number; lng: number }) {
  const destination: [number, number] = [lat, lng];
  const origin: [number, number] = CUBAO;

  const [routePoints, setRoutePoints] = useState<[number, number][]>([origin, destination]);
  const routePointsRef = useRef<[number, number][]>([origin, destination]);

  useEffect(() => {
    const fetchRoute = async () => {
      try {
        const url =
          `https://router.project-osrm.org/route/v1/driving/` +
          `${origin[1]},${origin[0]};${lng},${lat}` +
          `?overview=full&geometries=geojson`;
        const res = await fetch(url);
        const data = await res.json();
        if (data.routes?.[0]?.geometry?.coordinates) {
          const coords: [number, number][] = data.routes[0].geometry.coordinates.map(
            (c: [number, number]) => [c[1], c[0]],
          );
          setRoutePoints(coords);
          routePointsRef.current = coords;
        }
      } catch {
        /* keep fallback straight line */
      }
    };
    fetchRoute();
  }, [lat, lng]);

  const progressRef = useRef(0.05);
  const dirRef = useRef(1);
  const [truckPos, setTruckPos] = useState<[number, number]>(origin);

  useEffect(() => {
    const id = setInterval(() => {
      progressRef.current += 0.002 * dirRef.current;
      if (progressRef.current >= 0.65) dirRef.current = -1;
      if (progressRef.current <= 0.05) dirRef.current = 1;
      setTruckPos(interpolateRoute(progressRef.current, routePointsRef.current));
    }, 60);
    return () => clearInterval(id);
  }, []);

  const truckIcon = useMemo(() => L.divIcon({
    html: `<div style="background:#2563eb;width:36px;height:36px;border-radius:50%;display:flex;align-items:center;justify-content:center;border:3px solid white;box-shadow:0 3px 10px rgba(0,0,0,0.35);">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <rect x="1" y="3" width="15" height="13" rx="1"/>
        <path d="M16 8h4l3 3v5h-7V8z"/>
        <circle cx="5.5" cy="18.5" r="2.5"/>
        <circle cx="18.5" cy="18.5" r="2.5"/>
      </svg>
    </div>`,
    iconSize: [36, 36],
    iconAnchor: [18, 18],
    className: "",
  }), []);

  const labelIcon = useMemo(() => L.divIcon({
    html: `<div style="background:white;border-radius:8px;padding:3px 10px;box-shadow:0 2px 8px rgba(0,0,0,0.18);font-size:12px;font-weight:700;color:#1d4ed8;white-space:nowrap;">On the way</div>`,
    iconSize: [100, 24],
    iconAnchor: [50, 36],
    className: "",
  }), []);

  const destIcon = useMemo(() => L.divIcon({
    html: `<div style="display:flex;flex-direction:column;align-items:center;">
      <div style="background:#ef4444;width:30px;height:30px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);border:3px solid white;box-shadow:0 2px 8px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;">
        <div style="transform:rotate(45deg);background:white;border-radius:50%;width:8px;height:8px;"></div>
      </div>
    </div>`,
    iconSize: [30, 36],
    iconAnchor: [15, 36],
    className: "",
  }), []);

  return (
    <MapContainer
      center={destination}
      zoom={14}
      style={{ height: "100%", width: "100%" }}
      scrollWheelZoom={true}
      touchZoom={true}
      zoomControl={true}
    >
      <TileLayer
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution="&copy; OpenStreetMap contributors"
      />
      <FitBoundsToRoute points={routePoints} />
      <Polyline positions={routePoints} color="#ef4444" weight={4} opacity={0.9} />
      <Marker position={destination} icon={destIcon} />
      <Marker position={truckPos} icon={truckIcon} />
      <Marker position={[truckPos[0] + 0.0025, truckPos[1]]} icon={labelIcon} />
    </MapContainer>
  );
}

function CompletedDeliveryMap({ lat, lng }: { lat: number; lng: number }) {
  const destination: [number, number] = [lat, lng];
  const origin: [number, number] = CUBAO;

  const [routePoints, setRoutePoints] = useState<[number, number][]>([origin, destination]);

  useEffect(() => {
    const fetchRoute = async () => {
      try {
        const url =
          `https://router.project-osrm.org/route/v1/driving/` +
          `${origin[1]},${origin[0]};${lng},${lat}` +
          `?overview=full&geometries=geojson`;
        const res = await fetch(url);
        const data = await res.json();
        if (data.routes?.[0]?.geometry?.coordinates) {
          setRoutePoints(
            data.routes[0].geometry.coordinates.map((c: [number, number]) => [c[1], c[0]]),
          );
        }
      } catch { /* fallback */ }
    };
    fetchRoute();
  }, [lat, lng]);

  const deliveredIcon = useMemo(() => L.divIcon({
    html: `<div style="background:#16a34a;width:38px;height:38px;border-radius:50%;display:flex;align-items:center;justify-content:center;border:3px solid white;box-shadow:0 3px 10px rgba(0,0,0,0.3);">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <path d="M20 6L9 17l-5-5"/>
      </svg>
    </div>`,
    iconSize: [38, 38],
    iconAnchor: [19, 19],
    className: "",
  }), []);

  return (
    <MapContainer
      center={destination}
      zoom={14}
      style={{ height: "100%", width: "100%" }}
      scrollWheelZoom={true}
      touchZoom={true}
      zoomControl={true}
    >
      <TileLayer
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution="&copy; OpenStreetMap contributors"
      />
      <FitBoundsToRoute points={routePoints} />
      <Polyline positions={routePoints} color="#16a34a" weight={4} opacity={0.85} />
      <Marker position={destination} icon={deliveredIcon} />
    </MapContainer>
  );
}

interface OrderDetailsProps {
  order: OrderResponse;
  isOpen: boolean;
  onClose: () => void;
  onOrderUpdated?: () => void;
}

const paymentMethodLabels: Record<string, string> = {
  paymongo: "PayMongo",
  paymongo_gcash: "GCash (via PayMongo)",
  paymongo_grab_pay: "GrabPay (via PayMongo)",
  paymongo_paymaya: "Maya (via PayMongo)",
  paymongo_card: "Card (via PayMongo)",
  paymongo_dob: "BPI Online (via PayMongo)",
  paymongo_dob_ubp: "UnionBank (via PayMongo)",
  gcash: "GCash",
  paymaya: "PayMaya",
  bpi: "BPI Online",
  bdo: "BDO Online",
  unionbank: "UnionBank",
  card: "Credit/Debit Card",
};


const OrderDetails: React.FC<OrderDetailsProps> = ({
  order,
  isOpen,
  onClose,
  onOrderUpdated,
}) => {
  const [reviewingItem, setReviewingItem] = useState<OrderItemResponse | null>(
    null,
  );
  const [processingOrderAction, setProcessingOrderAction] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);
  const dragStartY = useRef<number>(0);
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const { addToast } = useToast();

  const handleDragStart = (e: React.TouchEvent) => {
    dragStartY.current = e.touches[0].clientY;
    setIsDragging(true);
  };

  const handleDragMove = (e: React.TouchEvent) => {
    if (!isDragging) return;
    const delta = e.touches[0].clientY - dragStartY.current;
    if (delta > 0) setDragY(delta);
  };

  const handleDragEnd = () => {
    setIsDragging(false);
    if (dragY > 120) {
      onClose();
    } else {
      setDragY(0);
    }
  };

  // Lock background scroll while modal is open
  useEffect(() => {
    const scrollY = window.scrollY;
    document.body.style.overflow = "hidden";
    document.body.style.position = "fixed";
    document.body.style.top = `-${scrollY}px`;
    document.body.style.width = "100%";
    return () => {
      document.body.style.overflow = "";
      document.body.style.position = "";
      document.body.style.width = "";
      const top = document.body.style.top;
      document.body.style.top = "";
      if (top) window.scrollTo(0, parseInt(top) * -1);
    };
  }, []);

  if (!isOpen) return null;

  const handleReviewSuccess = () => {
    if (onOrderUpdated) {
      onOrderUpdated();
    }
    setReviewingItem(null);
  };

  const handlePayNow = async () => {
    setProcessingOrderAction(true);
    try {
      const result = await apiService.payOrderNow(order.id);
      if (result.checkout_url) {
        window.location.href = result.checkout_url;
        return;
      }
      addToast("Redirecting to payment...", "info");
    } catch (err) {
      console.error("Failed to create payment session:", err);
      addToast("Unable to start payment. Please try again later.", "error");
    } finally {
      setProcessingOrderAction(false);
    }
  };

  const handleRequestReturn = async () => {
    setProcessingOrderAction(true);
    try {
      await apiService.requestOrderReturn(order.id);
      addToast("Return request submitted. Order moved to Return/Refund.", "success");
      if (onOrderUpdated) {
        onOrderUpdated();
      }
      onClose();
    } catch (err) {
      console.error("Failed to request return:", err);
      addToast("Unable to submit return request for this order.", "error");
    } finally {
      setProcessingOrderAction(false);
    }
  };

  const handleConfirmReceived = async () => {
    setProcessingOrderAction(true);
    try {
      await apiService.confirmOrderReceived(order.id);
      addToast("Order marked as received successfully.", "success");
      if (onOrderUpdated) {
        onOrderUpdated();
      }
      onClose();
    } catch (err) {
      console.error("Failed to confirm received order:", err);
      addToast("Unable to confirm this order as received.", "error");
    } finally {
      setProcessingOrderAction(false);
    }
  };

  const tabStatus = getTabStatusFromBackend(order.status);
  const canRequestReturn = tabStatus === "completed";
  const showMap =
    tabStatus === "to_receive" ||
    tabStatus === "completed" ||
    tabStatus === "cancelled";
  const preorderItemsCount = Number(order.preorder_items_count || 0);
  const inStockItemsCount = Number(order.in_stock_items_count || 0);

  const renderMap = () => {
    const isCompleted = tabStatus === "completed";
    const isCancelled = tabStatus === "cancelled";
    const isOnTheWay = !isCompleted && !isCancelled;

    if (isOnTheWay) {
      const lat = order.shipping_latitude != null ? parseFloat(String(order.shipping_latitude)) : 14.5995;
      const lng = order.shipping_longitude != null ? parseFloat(String(order.shipping_longitude)) : 120.9842;

      const shippedAt = order.shipped_at ? new Date(order.shipped_at) : new Date(order.created_at);
      const estStart = new Date(shippedAt); estStart.setDate(estStart.getDate() + 1);
      const estEnd = new Date(shippedAt); estEnd.setDate(estEnd.getDate() + 3);
      const fmt = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });

      return (
        <div className="space-y-2">
          <div className="rounded-xl overflow-hidden border border-border" style={{ height: 240 }}>
            <DeliveryMap lat={lat} lng={lng} />
          </div>
          <div className="flex items-center gap-2 px-1">
            <Truck className="w-4 h-4 text-primary flex-shrink-0" />
            <p className="text-sm font-semibold text-foreground">
              Estimated delivery: <span className="text-primary">{fmt(estStart)} – {fmt(estEnd)}</span>
            </p>
          </div>
        </div>
      );
    }

    if (isCompleted) {
      const lat = order.shipping_latitude != null ? parseFloat(String(order.shipping_latitude)) : 14.5995;
      const lng = order.shipping_longitude != null ? parseFloat(String(order.shipping_longitude)) : 120.9842;
      return (
        <div className="space-y-2">
          <div className="rounded-xl overflow-hidden border border-border" style={{ height: 240 }}>
            <CompletedDeliveryMap lat={lat} lng={lng} />
          </div>
          <div className="flex items-center gap-2 px-1">
            <CheckCircle className="w-4 h-4 text-green-600 flex-shrink-0" />
            <p className="text-sm font-semibold text-green-700 dark:text-green-400">
              Package delivered to your pinned location
            </p>
          </div>
        </div>
      );
    }

    return (
      <div className="relative h-40 bg-gray-100 dark:bg-gray-800 rounded-xl overflow-hidden border border-border">
        <div className="absolute inset-0 bg-gradient-to-br from-red-50 to-red-100 dark:from-red-900/20 dark:to-red-800/20 flex items-center justify-center">
          <div className="text-center">
            <X className="w-12 h-12 text-red-500 mx-auto mb-2" />
            <p className="text-sm font-medium text-foreground">Order Cancelled</p>
            <p className="text-xs text-muted-foreground">Order was cancelled before delivery</p>
          </div>
        </div>
        <div className="absolute bottom-3 left-3 bg-white dark:bg-gray-800 rounded-lg px-3 py-2 shadow-lg">
          <p className="text-sm font-medium text-red-600">Cancelled</p>
        </div>
      </div>
    );
  };

  const renderTrackingSteps = () => {
    const isCompleted = tabStatus === "completed";
    const isCancelled = tabStatus === "cancelled";

    const steps = [
      {
        label: "Shipped",
        completed: !isCancelled,
        icon: Package,
        cancelled: isCancelled,
      },
      {
        label: "Out for Delivery",
        completed: (tabStatus === "to_receive" || isCompleted) && !isCancelled,
        icon: Truck,
        current: tabStatus === "to_receive" && !isCompleted && !isCancelled,
        cancelled: isCancelled,
      },
      {
        label: isCancelled ? "Cancelled" : "Delivered",
        completed: isCompleted,
        icon: isCancelled ? X : CheckCircle,
        current: isCompleted || isCancelled,
        cancelled: isCancelled,
      },
    ];

    return (
      <div className="flex justify-between items-center mb-6">
        {steps.map((step, index) => (
          <div key={index} className="flex flex-col items-center flex-1">
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center mb-2 ${
                step.cancelled
                  ? "bg-red-500 text-white"
                  : step.completed
                    ? "bg-green-500 text-white"
                    : step.current
                      ? "bg-blue-500 text-white"
                      : "bg-gray-200 dark:bg-gray-700 text-gray-500"
              }`}
            >
              <step.icon className="w-5 h-5" />
            </div>
            <p
              className={`text-xs font-medium ${
                step.cancelled
                  ? "text-red-600"
                  : step.completed || step.current
                    ? "text-foreground"
                    : "text-muted-foreground"
              }`}
            >
              {step.label}
            </p>
          </div>
        ))}
      </div>
    );
  };

  const statusBadgeClass =
    tabStatus === "completed"
      ? "bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400"
      : tabStatus === "cancelled"
        ? "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400"
        : tabStatus === "to_pay"
          ? "bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400"
          : "bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400";

  return (
    <div className="fixed inset-0 !m-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm sm:p-4">
      <div
        ref={sheetRef}
        className="w-full sm:max-w-2xl bg-card sm:rounded-2xl rounded-t-3xl border-0 sm:border border-border shadow-2xl flex flex-col max-h-[92vh] sm:max-h-[88vh]"
        style={{ transform: `translateY(${dragY}px)`, transition: isDragging ? "none" : "transform 0.3s ease" }}
      >

        {/* Mobile drag handle — touch to dismiss */}
        <div
          className="w-full flex justify-center pt-3 pb-1 sm:hidden flex-shrink-0 cursor-grab active:cursor-grabbing touch-none"
          onTouchStart={handleDragStart}
          onTouchMove={handleDragMove}
          onTouchEnd={handleDragEnd}
        >
          <div className="w-10 h-1 rounded-full bg-border" />
        </div>

        {/* Header */}
        <div className="flex items-start justify-between px-5 pt-3 pb-4 sm:px-6 sm:pt-5 border-b border-border flex-shrink-0">
          <div className="flex-1 min-w-0 pr-3">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-bold text-foreground">Order Details</h2>
              <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${statusBadgeClass}`}>
                {getBackendStatusLabel(order.status)}
              </span>
              {order.has_preorder_items && (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 whitespace-nowrap">
                  {order.fulfillment_split === "mixed" ? "Split" : "Pre-order"}
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-0.5 truncate">{order.order_number}</p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="flex-shrink-0 size-8 rounded-full hover:bg-muted transition-colors flex items-center justify-center text-muted-foreground hover:text-foreground"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable content */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 space-y-4">

          {/* Status banners */}
          {(tabStatus === "to_ship" || tabStatus === "to_receive") && (
            <div className="flex items-start gap-3 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-xl px-4 py-3">
              <Clock className="w-4 h-4 text-green-600 mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-sm font-semibold text-green-700 dark:text-green-400">
                  {tabStatus === "to_receive" ? "Your order is on its way!" : "Being prepared for shipping."}
                </p>
                <p className="text-xs text-green-600/80 dark:text-green-400/70 mt-0.5">
                  Placed on {new Date(order.created_at).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
                </p>
              </div>
            </div>
          )}
          {tabStatus === "completed" && order.delivered_at && (
            <div className="flex items-center gap-3 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-xl px-4 py-3">
              <CheckCircle className="w-4 h-4 text-green-600 flex-shrink-0" />
              <p className="text-sm font-semibold text-green-700 dark:text-green-400">
                Delivered on {new Date(order.delivered_at).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
              </p>
            </div>
          )}
          {tabStatus === "cancelled" && (
            <div className="flex items-center gap-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl px-4 py-3">
              <X className="w-4 h-4 text-red-500 flex-shrink-0" />
              <p className="text-sm font-semibold text-red-600 dark:text-red-400">This order has been cancelled.</p>
            </div>
          )}

          {/* Map & tracking */}
          {showMap && (
            <div className="space-y-3">
              {renderMap()}
              {renderTrackingSteps()}
            </div>
          )}

          {/* Pre-order notice */}
          {order.has_preorder_items && (
            <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl px-4 py-3">
              <p className="text-sm font-semibold text-amber-700 dark:text-amber-300">Pre-order Fulfillment</p>
              <p className="text-xs text-amber-700/80 dark:text-amber-200/80 mt-0.5">
                {order.fulfillment_split === "mixed"
                  ? `Split shipment: ${inStockItemsCount} in-stock + ${preorderItemsCount} pre-order item(s).`
                  : `This order includes ${preorderItemsCount} pre-order item(s).`}
              </p>
            </div>
          )}

          {/* 2-col grid on sm+ */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Delivery Address */}
            <div className="bg-muted/30 rounded-xl p-4 space-y-1">
              <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5 mb-2">
                <MapPin className="w-3.5 h-3.5" /> Delivery Address
              </p>
              <p className="text-sm font-semibold text-foreground">{order.shipping_recipient_name}</p>
              {order.shipping_phone && (
                <p className="text-sm text-primary font-medium">{order.shipping_phone}</p>
              )}
              <p className="text-xs text-muted-foreground leading-relaxed">{order.shipping_full_address}</p>
            </div>

            {/* Payment Method */}
            <div className="bg-muted/30 rounded-xl p-4">
              <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5 mb-2">
                <CreditCard className="w-3.5 h-3.5" /> Payment Method
              </p>
              <p className="text-sm font-semibold text-foreground">
                {paymentMethodLabels[order.payment_method] || order.payment_method || "Not specified"}
              </p>
              {order.customer_notes && (
                <div className="mt-3 pt-3 border-t border-border">
                  <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide mb-1">Note</p>
                  <p className="text-xs text-muted-foreground">{order.customer_notes}</p>
                </div>
              )}
            </div>
          </div>

          {/* Courier booking — present once an admin has booked delivery */}
          {order.delivery && (
            <div className="bg-muted/30 rounded-xl p-4 space-y-2">
              <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5 mb-2">
                <Truck className="w-3.5 h-3.5" /> Delivery
              </p>
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className="text-sm font-semibold text-foreground">
                  {order.delivery.courier_display}
                </span>
                {order.delivery.tracking_number && (
                  <span className="text-xs text-muted-foreground font-mono">
                    {order.delivery.tracking_number}
                  </span>
                )}
              </div>
              {order.delivery.tracking_url && (
                <a
                  href={order.delivery.tracking_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block text-xs font-semibold text-primary hover:underline"
                >
                  Track your parcel
                </a>
              )}
              {order.delivery.estimated_delivery_date && (
                <p className="text-xs text-muted-foreground">
                  Estimated arrival:{" "}
                  <span className="text-foreground font-medium">
                    {new Date(order.delivery.estimated_delivery_date).toLocaleDateString()}
                  </span>
                </p>
              )}
              {order.delivery.fee_amount !== null && (
                <div className="mt-2 pt-2 border-t border-border">
                  <p className="text-xs text-muted-foreground">
                    Delivery fee{" "}
                    <span className="text-foreground font-semibold">
                      ₱{order.delivery.fee_amount.toFixed(2)}
                    </span>{" "}
                    — please prepare this amount to pay the rider on arrival. It is
                    not included in your order total below.
                  </p>
                </div>
              )}
              {order.delivery.notes && (
                <p className="text-xs text-muted-foreground">{order.delivery.notes}</p>
              )}
            </div>
          )}

          {/* Order Items */}
          <div>
            <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5 mb-3">
              <Package className="w-3.5 h-3.5" /> Order Items ({order.items.length})
            </p>
            <div className="space-y-2">
              {order.items.map((item) => (
                <div key={item.id} className="bg-card border border-border rounded-xl p-3">
                  <div className="flex gap-3">
                    <div className="w-14 h-14 sm:w-16 sm:h-16 bg-muted rounded-lg overflow-hidden flex-shrink-0">
                      {item.product_image ? (
                        <img src={item.product_image} alt={item.product_name} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Package className="w-5 h-5 text-muted-foreground" />
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="font-semibold text-foreground text-sm leading-tight line-clamp-2 flex-1">
                          {item.product_name}
                        </h4>
                        <p className="font-bold text-foreground text-sm flex-shrink-0">
                          ₱{parseFloat(String(item.line_total)).toFixed(2)}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5 mt-1">
                        {item.variant_info && (
                          <span className="text-[11px] text-muted-foreground">{item.variant_info}</span>
                        )}
                        {item.is_personalized && (
                          <span className="px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 text-[10px] font-medium">✦ Personalized</span>
                        )}
                        {item.is_preorder && (
                          <span className="px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 text-[10px] font-medium">Pre-order</span>
                        )}
                      </div>
                      <div className="flex items-center justify-between mt-1">
                        <span className="text-xs text-muted-foreground">
                          x{item.quantity}{item.quantity > 1 && <span className="ml-1">· ₱{parseFloat(String(item.unit_price)).toFixed(2)} ea.</span>}
                        </span>
                        {item.is_preorder && (
                          <span className="text-[11px] text-amber-600 dark:text-amber-400">Queue #{item.preorder_queue_position || "–"}</span>
                        )}
                      </div>
                      {item.design_name && (
                        <p className="text-xs text-muted-foreground mt-1 truncate">Design: {item.design_name}</p>
                      )}
                      {item.design_preview_url && (
                        <img src={item.design_preview_url} alt={item.design_name || "custom preview"} className="mt-2 w-12 h-12 rounded-lg object-cover border border-border" />
                      )}
                      {item.is_preorder && item.preorder_message && (
                        <p className="text-xs text-amber-600 dark:text-amber-400 mt-1">{item.preorder_message}</p>
                      )}
                      {order.status === "delivered" && (
                        <div className="mt-2 pt-2 border-t border-border">
                          {item.has_review ? (
                            <div className="flex items-center gap-1.5 text-xs text-green-600 dark:text-green-400">
                              <CheckCircle className="w-3.5 h-3.5" /> Reviewed
                            </div>
                          ) : item.product_id === null ? (
                            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                              <XCircle className="w-3.5 h-3.5" /> Product no longer available
                            </div>
                          ) : (
                            <button
                              onClick={() => setReviewingItem(item)}
                              className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 text-xs font-medium hover:bg-amber-200 transition-all"
                            >
                              <Star className="w-3 h-3" /> Write Review
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Order Totals */}
            <div className="mt-3 rounded-xl bg-muted/30 px-4 py-3 space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="text-foreground">₱{parseFloat(String(order.subtotal)).toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Shipping</span>
                {/* Delivery is booked with a third-party courier and settled
                    directly with the rider, so nothing is charged here. */}
                <span className="text-foreground">
                  {parseFloat(String(order.shipping_cost)) === 0
                    ? "Paid to courier"
                    : `₱${parseFloat(String(order.shipping_cost)).toFixed(2)}`}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-border">
                <span className="font-bold text-foreground">Total</span>
                <span className="font-bold text-primary text-base">₱{parseFloat(String(order.total)).toFixed(2)}</span>
              </div>
            </div>
          </div>

          {/* Return/Refund */}
          <div className="pt-2">
            <button
              type="button"
              onClick={handleRequestReturn}
              disabled={!canRequestReturn || processingOrderAction}
              className="w-full flex items-center justify-between px-4 py-3 bg-muted/30 hover:bg-muted/50 rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 bg-red-500 rounded-full flex items-center justify-center flex-shrink-0">
                  <Phone className="w-3.5 h-3.5 text-white" />
                </div>
                <span className="text-sm font-medium text-foreground">
                  {processingOrderAction ? "Submitting..." : "Request Return / Refund"}
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-muted-foreground" />
            </button>
            {!canRequestReturn && (
              <p className="text-[11px] text-muted-foreground mt-1.5 px-1">Available after order is delivered.</p>
            )}
          </div>

        </div>

        {/* Footer actions */}
        <div className="flex-shrink-0 px-5 sm:px-6 py-4 border-t border-border flex gap-3">
          {tabStatus === "to_receive" && (
            <button onClick={handleConfirmReceived} disabled={processingOrderAction}
              className="flex-1 h-11 rounded-full bg-green-600 text-white text-sm font-bold hover:bg-green-700 transition-colors disabled:opacity-60">
              {processingOrderAction ? "Processing..." : "Order Received"}
            </button>
          )}
          {tabStatus === "to_pay" && (
            <button onClick={handlePayNow} disabled={processingOrderAction || !isOrderPayable(order.status)}
              className="flex-1 h-11 rounded-full bg-primary text-primary-foreground text-sm font-bold hover:brightness-95 transition-all disabled:opacity-60">
              {processingOrderAction ? "Processing..." : "Pay Now"}
            </button>
          )}
          <button onClick={onClose}
            className="flex-1 h-11 rounded-full border border-border text-sm font-semibold text-foreground hover:bg-muted transition-colors">
            Close
          </button>
        </div>
      </div>

      {reviewingItem && (
        <ReviewModal isOpen={!!reviewingItem} onClose={() => setReviewingItem(null)} orderItem={reviewingItem} onSuccess={handleReviewSuccess} />
      )}
    </div>
  );
};

export default OrderDetails;
