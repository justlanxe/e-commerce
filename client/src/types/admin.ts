export type AdminRole = "super-admin" | "admin" | "warehouse-manager" | "warehouse-staff" | "graphic-designer";

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  avatar?: string;
  role: AdminRole;
}

export interface User {
  id: string;
  name: string;
  email: string;
  avatar?: string;
  status: "active" | "inactive" | "suspended";
  role: "customer" | "admin" | "super-admin" | "warehouse-manager" | "warehouse-staff" | "graphic-designer";
  createdAt: string;
  updatedAt: string;
  lastLogin?: string;
  totalOrders: number;
  completedOrders?: number;
  cancelledOrders?: number;
  totalSpent: number;
  phoneNumber?: string;
  address?: {
    street: string;
    city: string;
    state: string;
    zipCode: string;
    country: string;
  };
  assignedWarehouseIds?: string[];
  uploaded_fonts?: Array<{ name: string; source: string }>;
  uploaded_images?: Array<{ id: string; name: string; source: string }>;
  jobTitle?: string;
  department?: string;
  employeeId?: string;
  internalNotes?: string;
  // Staff activity stats
  ordersProcessed?: number;
  totalActions?: number;
}

export interface RecentlyDeletedProductEntry {
  product: Product;
  deletedAt: string;
  purgeAt: string;
}

export interface Product {
  id: string;
  name: string;
  description: string;
  category: string;
  price: number;
  discountPrice?: number;
  saleStartsAt?: string | null;
  saleEndsAt?: string | null;
  stock: number;
  allowPreorder?: boolean;
  preorderMessage?: string;
  image: string;
  images?: string[];
  status: "active" | "inactive" | "deleted" | "permanently_deleted" | "out-of-stock";
  sku: string;
  createdAt: string;
  updatedAt: string;
  isPersonalized?: boolean;
  isCustomizable?: boolean;
  material?: 'wood' | 'slate' | 'glass';
  customizationDisplayName?: string;
  customizationPreviewImageUrl?: string;
  customizationSupports3d?: boolean;
  customization3dModelUrl?: string;
  customizationPlacements?: Array<{
    id: string;
    label: string;
    description?: string;
    svgX: number;
    svgY: number;
    width?: number;
    height?: number;
    rotation?: number;
    shape?: string;
    cornerRadius?: number;
  }>;
  customizationImageRotations?: Record<number, number>;
  customizationImageScale?: number;
  customizationAvailableImages?: string[];
  totalSold?: number;
  variantAttributes?: Array<{ name: string; values: string[] }>;
  variants?: Array<{
    id: number;
    sku: string;
    attributes: Record<string, string>;
    price: number;
    stock_quantity: number;
    is_available: boolean;
  }>;
}

export interface DashboardStats {
  totalProducts: number;
  totalSales: number;
  revenue: number;
  activeUsers: number;
  salesGrowth: number;
  revenueGrowth: number;
  productsGrowth: number;
  usersGrowth: number;
}

export interface SalesData {
  date: string;
  sales: number;
  revenue: number;
}

export type AnalyticsGranularity = "day" | "week" | "month" | "year";

export type AnalyticsWeekStart = "monday" | "sunday";

export interface SalesAnalyticsQuery {
  start_date: string;
  end_date: string;
  granularity: AnalyticsGranularity;
  compare?: boolean;
  timezone?: string;
  week_start?: AnalyticsWeekStart;
}

export interface SalesAnalyticsSummary {
  orders: number;
  revenue: number;
  average_order_value: number;
}

export interface SalesAnalyticsBucket {
  period_start: string;
  period_end: string;
  label: string;
  orders: number;
  revenue: number;
  average_order_value: number;
}

export interface SalesAnalyticsCompareMeta {
  start_date: string;
  end_date: string;
  label: string;
}

export interface SalesAnalyticsDeltas {
  orders_pct: number;
  revenue_pct: number;
  average_order_value_pct: number;
}

export interface SalesAnalyticsCompare {
  meta: SalesAnalyticsCompareMeta;
  summary: SalesAnalyticsSummary;
  series: SalesAnalyticsBucket[];
  deltas: SalesAnalyticsDeltas;
}

export interface SalesAnalyticsResponse {
  meta: {
    request: {
      start_date: string;
      end_date: string;
      granularity: AnalyticsGranularity;
      compare: boolean;
      timezone: string;
      week_start: AnalyticsWeekStart;
    };
    period: {
      label: string;
      bucket_count: number;
    };
    last_updated: string;
  };
  summary: SalesAnalyticsSummary;
  series: SalesAnalyticsBucket[];
  compare: SalesAnalyticsCompare | null;
}

export interface RecentActivity {
  id: string;
  type: "order" | "product" | "user" | "warehouse" | "review" | "category" | "system";
  message: string;
  timestamp: string;
  user?: string;
  status?: "success" | "warning" | "error" | "info";
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: "info" | "warning" | "error" | "success";
  timestamp: string;
  read: boolean;
}

export type ProductFormData = Omit<Product, "id" | "createdAt" | "updatedAt">;

export interface UserFormData {
  name: string;
  email: string;
  avatar?: string;
  status: User["status"];
  role: User["role"];
  phoneNumber?: string;
  jobTitle?: string;
  department?: string;
  employeeId?: string;
  internalNotes?: string;
  assignedWarehouseIds?: string[];
  uploaded_fonts?: Array<{ name: string; source: string }>;
  uploaded_images?: Array<{ id: string; name: string; source: string }>;
  credentialMode?: "invite" | "temporary_password";
  temporaryPassword?: string;
  // Read-only stats passed through for edit/view modes (not sent to server on create)
  totalOrders?: number;
  completedOrders?: number;
  cancelledOrders?: number;
  totalSpent?: number;
}

export interface Warehouse {
  id: string;
  name: string;
  warehouseRole?: "supply" | "fulfillment";
  description?: string;
  flowPosition?: number;
  flowStage?: string;
  flowRole?: "source" | "node" | "destination";
  location: {
    address: string;
    city: string;
    state: string;
    zipCode: string;
    country: string;
  };
  manager: string;
  totalProducts: number;
  totalValue: number;
  capacity: number;
  utilizationRate: number;
  status: "active" | "inactive" | "maintenance";
  createdAt: string;
  lastUpdated: string;
}

export interface InventoryItem {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  warehouseId: string;
  warehouseName: string;
  quantity: number;
  reservedQuantity: number;
  availableQuantity: number;
  reorderPoint: number;
  maxStock: number;
  unitCost: number;
  totalValue: number;
  lastRestocked: string;
  supplier: string;
  category: string;
  status: "in-stock" | "low-stock" | "out-of-stock" | "discontinued";
}

export interface WarehouseInventoryMovement {
  id: number;
  inventory_item: number | null;
  warehouse: number;
  warehouse_name: string;
  product: number | null;
  sku: string;
  product_name: string;
  movement_type: "receipt" | "transfer_in" | "transfer_out" | "adjustment" | "issue";
  quantity_delta: number;
  quantity_after: number;
  unit_cost_applied: number;
  total_cost_delta: number;
  reference_type: string;
  reference_id: string;
  notes: string;
  performed_by: number | null;
  performed_by_name: string;
  created_at: string;
}

export type TransferOrderStatus =
  | "draft"
  | "pending_approval"
  | "approved"
  | "in_transit"
  | "partially_received"
  | "completed"
  | "rejected"
  | "cancelled";

export interface TransferOrderLine {
  id: number;
  source_inventory_item: number;
  product: number | null;
  sku: string;
  product_name: string;
  requested_quantity: number;
  approved_quantity: number;
  shipped_quantity: number;
  received_quantity: number;
  outstanding_to_ship: number;
  outstanding_to_receive: number;
  variance_quantity: number;
  unit_cost_snapshot_at_ship: number;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface TransferOrderStatusHistoryEntry {
  id: number;
  from_status: string;
  to_status: string;
  changed_by: number | null;
  changed_by_name: string;
  notes: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface TransferOrder {
  id: number;
  movement_number?: string;
  transfer_number: string;
  document_type?: "product_movement";
  status: TransferOrderStatus;
  source_warehouse: number;
  source_warehouse_name: string;
  destination_warehouse: number;
  destination_warehouse_name: string;
  reason_code: string;
  notes: string;
  requested_by: number | null;
  requested_by_name: string;
  approved_by: number | null;
  approved_by_name: string;
  shipped_by: number | null;
  shipped_by_name: string;
  received_by: number | null;
  received_by_name: string;
  submitted_at: string | null;
  approved_at: string | null;
  shipped_at: string | null;
  received_at: string | null;
  total_requested_quantity: number;
  total_approved_quantity: number;
  total_shipped_quantity: number;
  total_received_quantity: number;
  lines: TransferOrderLine[];
  status_history: TransferOrderStatusHistoryEntry[];
  created_at: string;
  updated_at: string;
}

export type ProductMovementStatus = TransferOrderStatus;
export type ProductMovementLine = TransferOrderLine;
export type ProductMovementStatusHistoryEntry = TransferOrderStatusHistoryEntry;
export type ProductMovement = TransferOrder;

export interface ProductPricingHistoryEntry {
  id: number;
  product_id: number;
  previous_base_price: number;
  new_base_price: number;
  minimum_margin_pct: number;
  weighted_unit_cost_at_change: number;
  reason: string;
  changed_by: number | null;
  changed_by_name: string;
  changed_at: string;
}

export interface InventoryEconomicsSummary {
  sales_delivered: number;
  cogs_delivered: number;
  gross_income_delivered: number;
  current_inventory_value: number;
  delivered_items_without_cogs: number;
  estimated_cogs_delivered?: number;
  estimated_gross_income?: number;
}

export type WarehouseFormData = Omit<
  Warehouse,
  | "id"
  | "createdAt"
  | "lastUpdated"
  | "totalProducts"
  | "totalValue"
  | "utilizationRate"
>;
export type InventoryFormData = Omit<
  InventoryItem,
  | "id"
  | "warehouseName"
  | "availableQuantity"
  | "totalValue"
  | "lastRestocked"
  | "status"
>;

export interface Testimonial {
  id: string;
  customerName: string;
  customerEmail: string;
  customerAvatar?: string;
  rating: 1 | 2 | 3 | 4 | 5;
  title: string;
  comment: string;
  productId?: string;
  productName?: string;
  imageUrl?: string;
  imageUrls?: string[];
  isApproved: boolean;
  showOnLandingPage: boolean;
  createdAt: string;
  updatedAt: string;
  status: "pending" | "approved" | "rejected";
}

export type TestimonialFormData = Omit<
  Testimonial,
  "id" | "createdAt" | "updatedAt"
>;

export interface Review {
  id: string;
  userId: number;
  userName: string;
  userAvatarUrl?: string;
  productId: number;
  productName: string;
  orderItemId: number | null;
  orderNumber: string | null;
  rating: 1 | 2 | 3 | 4 | 5;
  title: string;
  comment: string;
  imageUrl: string;
  imageUrls?: string[];
  isApproved: boolean;
  showOnLanding?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Design {
  id: string;
  name: string;
  description: string;
  image: string;
  status: "active" | "inactive";
  createdAt: string;
  updatedAt: string;
}

export type DesignFormData = Omit<Design, "id" | "createdAt" | "updatedAt">;
