export type BackendOrderStatus =
  | "pending"
  | "confirmed"
  | "paid"
  | "processing"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "refunded";

export type CustomerOrderTabStatus =
  | "all"
  | "to_pay"
  | "to_ship"
  | "to_receive"
  | "completed"
  | "cancelled"
  | "return_refund";

export interface OrderStatusMeta {
  backendStatus: BackendOrderStatus;
  adminLabel: string;
  customerLabel: string;
  tab: CustomerOrderTabStatus;
  badgeClass: string;
}

export const ORDER_STATUS_META: Record<BackendOrderStatus, OrderStatusMeta> = {
  pending: {
    backendStatus: "pending",
    adminLabel: "To Pay - Pending",
    customerLabel: "Pending Payment",
    tab: "to_pay",
    badgeClass:
      "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400",
  },
  confirmed: {
    backendStatus: "confirmed",
    adminLabel: "To Pay - Confirmed",
    customerLabel: "Payment Confirmed",
    tab: "to_pay",
    // Green, not red — payment has already been submitted/confirmed here,
    // so the red used for "pending" (still unpaid) reads as a problem when
    // there isn't one and confuses admins into thinking it's unpaid.
    badgeClass:
      "bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400",
  },
  paid: {
    backendStatus: "paid",
    adminLabel: "To Ship - Paid",
    customerLabel: "To Ship",
    tab: "to_ship",
    badgeClass:
      "bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400",
  },
  processing: {
    backendStatus: "processing",
    adminLabel: "To Ship - Processing",
    customerLabel: "Processing",
    tab: "to_ship",
    badgeClass:
      "bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400",
  },
  shipped: {
    backendStatus: "shipped",
    adminLabel: "To Receive - Shipped",
    customerLabel: "Shipped",
    tab: "to_receive",
    badgeClass:
      "bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400",
  },
  delivered: {
    backendStatus: "delivered",
    adminLabel: "Completed - Delivered",
    customerLabel: "Delivered",
    tab: "completed",
    badgeClass:
      "bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400",
  },
  cancelled: {
    backendStatus: "cancelled",
    adminLabel: "Cancelled",
    customerLabel: "Cancelled",
    tab: "cancelled",
    badgeClass:
      "bg-gray-100 dark:bg-gray-900/30 text-gray-700 dark:text-gray-400",
  },
  refunded: {
    backendStatus: "refunded",
    adminLabel: "Return/Refund",
    customerLabel: "Refunded",
    tab: "return_refund",
    badgeClass:
      "bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-400",
  },
};

export const BACKEND_ORDER_STATUS_OPTIONS: BackendOrderStatus[] = [
  "confirmed",
  "paid",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
  "refunded",
];

export const CUSTOMER_TAB_LABELS: Record<CustomerOrderTabStatus, string> = {
  all: "All",
  to_pay: "To Pay",
  to_ship: "To Ship",
  to_receive: "To Receive",
  completed: "Completed",
  cancelled: "Cancelled",
  return_refund: "Return/Refund",
};

export function getTabStatusFromBackend(
  status: string,
): CustomerOrderTabStatus {
  if (status in ORDER_STATUS_META) {
    return ORDER_STATUS_META[status as BackendOrderStatus].tab;
  }
  return "to_pay";
}

export function getBackendStatusLabel(status: string): string {
  if (status in ORDER_STATUS_META) {
    return ORDER_STATUS_META[status as BackendOrderStatus].customerLabel;
  }
  return status;
}

export function getAdminStatusLabel(status: string): string {
  if (status in ORDER_STATUS_META) {
    return ORDER_STATUS_META[status as BackendOrderStatus].adminLabel;
  }
  return status;
}

export function getBackendStatusBadgeClass(status: string): string {
  if (status in ORDER_STATUS_META) {
    return ORDER_STATUS_META[status as BackendOrderStatus].badgeClass;
  }
  return "bg-primary/10 text-primary";
}
