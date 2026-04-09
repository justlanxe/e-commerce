export interface AdminUser {
  id: string;
  name: string;
  email: string;
  avatar?: string;
  role: "admin" | "super-admin" | "manager";
}

export interface User {
  id: string;
  name: string;
  email: string;
  avatar?: string;
  status: "active" | "inactive" | "suspended";
  role: "customer" | "admin" | "super-admin" | "manager";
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
  stock: number;
  minimumQuantity: number;
  maximumQuantity: number;
  allowPreorder?: boolean;
  preorderMessage?: string;
  image: string;
  images?: string[];
  status: "active" | "inactive" | "out-of-stock";
  sku: string;
  createdAt: string;
  updatedAt: string;
  tags: string[];
  isPersonalized?: boolean;
  isCustomizable?: boolean;
  customizationProductType?: "chopping-board" | "knife-handle" | "mug-lid" | "";
  customizationDisplayName?: string;
  customizationPreviewImageUrl?: string;
  customizationSupports3d?: boolean;
  customization3dModelUrl?: string;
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

export interface RecentActivity {
  id: string;
  type: "order" | "product" | "user" | "system";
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
export type UserFormData = Omit<
  User,
  "id" | "createdAt" | "updatedAt" | "lastLogin"
>;

export interface Warehouse {
  id: string;
  name: string;
  warehouseType?: "mighty-mart" | "kst" | "storage";
  location: {
    address: string;
    city: string;
    state: string;
    zipCode: string;
    country: string;
  };
  manager: string;
  phone: string;
  email: string;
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
