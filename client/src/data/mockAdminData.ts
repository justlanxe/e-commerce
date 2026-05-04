import type {
  Product,
  User,
  DashboardStats,
  SalesData,
  RecentActivity,
  NotificationItem,
  Warehouse,
  InventoryItem,
  TransferOrder,
  WarehouseInventoryMovement,
  Testimonial,
} from "../types/admin";
import type { AdminOrderResponse, OrderItemResponse } from "../services/api";

export const mockProducts: Product[] = [
  {
    id: "1",
    name: "Bamboo Chopping Board",
    description: "Premium bamboo chopping board perfect for your kitchen",
    category: "Chopping Board",
    price: 24.99,
    discountPrice: 19.99,
    stock: 150,
    image:
      "https://images.unsplash.com/photo-1544787219-7f47ccb76574?w=300&h=300&fit=crop",
    status: "active",
    sku: "CB-001",
    createdAt: "2024-01-15T10:00:00Z",
    updatedAt: "2024-01-20T14:30:00Z",
    tags: ["bamboo", "kitchen", "premium"],
    minimumQuantity: 1,
    maximumQuantity: 100,
  },
  {
    id: "2",
    name: "Chef's Kitchen Knife",
    description: "Professional kitchen knife with ergonomic wooden handle",
    category: "Kitchen Knives",
    price: 18.5,
    stock: 0,
    image:
      "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=300&h=300&fit=crop",
    status: "out-of-stock",
    sku: "KN-001",
    createdAt: "2024-01-12T09:00:00Z",
    updatedAt: "2024-01-22T11:15:00Z",
    tags: ["knife", "kitchen", "chef"],
    minimumQuantity: 1,
    maximumQuantity: 100,
  },
  {
    id: "3",
    name: "Wireless Phone Charger",
    description: "Fast wireless charging pad compatible with all devices",
    category: "Electronics",
    price: 45.0,
    stock: 75,
    image:
      "https://images.unsplash.com/photo-1586953208448-b95a79798f07?w=300&h=300&fit=crop",
    status: "active",
    sku: "ELEC-001",
    createdAt: "2024-01-10T16:20:00Z",
    updatedAt: "2024-01-25T13:45:00Z",
    tags: ["wireless", "charging", "electronics"],
    minimumQuantity: 1,
    maximumQuantity: 100,
  },
  {
    id: "4",
    name: "Artisan Notebook Set",
    description: "Set of 3 handcrafted notebooks with premium paper",
    category: "Stationery",
    price: 32.99,
    stock: 45,
    image:
      "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=300&h=300&fit=crop",
    status: "active",
    sku: "STAT-001",
    createdAt: "2024-01-08T12:00:00Z",
    updatedAt: "2024-01-24T15:30:00Z",
    tags: ["notebook", "artisan", "paper", "set"],
    minimumQuantity: 1,
    maximumQuantity: 100,
  },
  {
    id: "5",
    name: "Bluetooth Headphones",
    description: "Premium noise-canceling wireless headphones",
    category: "Electronics",
    price: 129.99,
    discountPrice: 99.99,
    stock: 25,
    image:
      "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=300&h=300&fit=crop",
    status: "active",
    sku: "ELEC-002",
    createdAt: "2024-01-05T14:30:00Z",
    updatedAt: "2024-01-26T10:00:00Z",
    tags: ["bluetooth", "headphones", "noise-canceling"],
    minimumQuantity: 1,
    maximumQuantity: 100,
  },
  {
    id: "6",
    name: "Travel Water Bottle",
    description: "Insulated stainless steel bottle keeps drinks hot/cold",
    category: "Drinkware",
    price: 28.75,
    stock: 120,
    image:
      "https://images.unsplash.com/photo-1602143407151-7111542de6e8?w=300&h=300&fit=crop",
    status: "active",
    sku: "DRINK-001",
    createdAt: "2024-01-03T08:45:00Z",
    updatedAt: "2024-01-23T16:20:00Z",
    tags: ["travel", "insulated", "stainless-steel"],
    minimumQuantity: 1,
    maximumQuantity: 100,
  },
  {
    id: "7",
    name: "Stainless Can Opener",
    description: "Heavy-duty stainless steel can opener with soft-grip handle",
    category: "Kitchen Tools",
    price: 15.5,
    stock: 210,
    image:
      "https://images.unsplash.com/photo-1600185365526-3a2ce3cdb9eb?w=300&h=300&fit=crop",
    status: "active",
    sku: "CO-001",
    createdAt: "2024-01-02T09:10:00Z",
    updatedAt: "2024-01-22T10:45:00Z",
    tags: ["kitchen", "tools", "stainless"],
    minimumQuantity: 1,
    maximumQuantity: 120,
  },
  {
    id: "8",
    name: "Laptop Stand",
    description: "Adjustable aluminum laptop stand with cable routing",
    category: "Office Accessories",
    price: 39.0,
    stock: 85,
    image:
      "https://images.unsplash.com/photo-1522199755839-a2bacb67c546?w=300&h=300&fit=crop",
    status: "active",
    sku: "STAND-001",
    createdAt: "2024-01-07T13:30:00Z",
    updatedAt: "2024-01-24T12:15:00Z",
    tags: ["office", "ergonomic", "aluminum"],
    minimumQuantity: 1,
    maximumQuantity: 80,
  },
  {
    id: "9",
    name: "Water Bottle",
    description: "Lightweight BPA-free water bottle for everyday carry",
    category: "Accessories",
    price: 12.75,
    stock: 160,
    image:
      "https://images.unsplash.com/photo-1526401485004-2fda9f6d44de?w=300&h=300&fit=crop",
    status: "active",
    sku: "BOTTLE-001",
    createdAt: "2024-01-09T11:05:00Z",
    updatedAt: "2024-01-25T09:20:00Z",
    tags: ["hydration", "portable", "bpa-free"],
    minimumQuantity: 1,
    maximumQuantity: 200,
  },
  {
    id: "10",
    name: "Bluetooth Speaker",
    description: "Compact Bluetooth speaker with 12-hour battery life",
    category: "Electronics",
    price: 55.0,
    stock: 60,
    image:
      "https://images.unsplash.com/photo-1518441902110-5c4f1c7d5ff6?w=300&h=300&fit=crop",
    status: "active",
    sku: "SPEAK-001",
    createdAt: "2024-01-06T10:20:00Z",
    updatedAt: "2024-01-26T11:10:00Z",
    tags: ["audio", "wireless", "portable"],
    minimumQuantity: 1,
    maximumQuantity: 90,
  },
];

// Connected mock exports are declared later in the file.

export const mockWarehouses: Warehouse[] = [
  {
    id: "1",
    name: "Mighty Mart",
    warehouseRole: "supply",
    description: "Supplier storage hub for upstream inventory staging.",
    flowStage: "Supplier Storage",
    flowPosition: 1,
    flowRole: "source",
    location: {
      address: "4567 Commerce Drive",
      city: "Chicago",
      state: "IL",
      zipCode: "60601",
      country: "United States",
    },
    manager: "Michael Rodriguez",
    phone: "+1 (555) 987-6543",
    email: "michael.rodriguez@mightymart.com",
    totalProducts: 2156,
    totalValue: 287950.75,
    capacity: 3500,
    utilizationRate: 61.6,
    status: "active",
    createdAt: "2023-06-20T14:00:00Z",
    lastUpdated: "2024-01-26T11:45:00Z",
  },
  {
    id: "2",
    name: "KST Main",
    warehouseRole: "fulfillment",
    description: "Primary fulfillment center for customer-ready stock.",
    flowStage: "Fulfillment Hub",
    flowPosition: 2,
    flowRole: "destination",
    location: {
      address: "1250 Industrial Blvd",
      city: "Los Angeles",
      state: "CA",
      zipCode: "90021",
      country: "United States",
    },
    manager: "Sarah Johnson",
    phone: "+1 (555) 123-4567",
    email: "sarah.johnson@kst.com",
    totalProducts: 1247,
    totalValue: 156780.5,
    capacity: 2000,
    utilizationRate: 62.4,
    status: "active",
    createdAt: "2023-08-15T10:00:00Z",
    lastUpdated: "2024-01-26T09:30:00Z",
  },
  {
    id: "3",
    name: "Central Storage",
    warehouseRole: "fulfillment",
    description: "Overflow storage for seasonal and slow-moving inventory.",
    flowStage: "Buffer Storage",
    flowPosition: 3,
    flowRole: "node",
    location: {
      address: "9200 Grove Yard",
      city: "Dallas",
      state: "TX",
      zipCode: "75001",
      country: "United States",
    },
    manager: "Ana Ramirez",
    phone: "+1 (555) 321-7788",
    email: "ana.ramirez@kst.com",
    totalProducts: 842,
    totalValue: 93250.0,
    capacity: 1500,
    utilizationRate: 56.1,
    status: "active",
    createdAt: "2023-09-10T09:00:00Z",
    lastUpdated: "2024-01-26T08:15:00Z",
  },
];

export const mockInventoryItems: InventoryItem[] = [
  {
    id: "inv-001",
    productId: "1",
    productName: "Bamboo Chopping Board",
    sku: "CB-001",
    warehouseId: "2",
    warehouseName: "KST Main",
    quantity: 85,
    reservedQuantity: 15,
    availableQuantity: 70,
    reorderPoint: 25,
    maxStock: 200,
    unitCost: 12.5,
    totalValue: 1062.5,
    lastRestocked: "2024-01-20T10:00:00Z",
    supplier: "Bamboo Craft Ltd",
    category: "Chopping Board",
    status: "in-stock",
  },
  {
    id: "inv-002",
    productId: "1",
    productName: "Bamboo Chopping Board",
    sku: "CB-001",
    warehouseId: "1",
    warehouseName: "Mighty Mart",
    quantity: 65,
    reservedQuantity: 8,
    availableQuantity: 57,
    reorderPoint: 25,
    maxStock: 150,
    unitCost: 12.5,
    totalValue: 812.5,
    lastRestocked: "2024-01-18T14:30:00Z",
    supplier: "Bamboo Craft Ltd",
    category: "Chopping Board",
    status: "in-stock",
  },
  {
    id: "inv-003",
    productId: "2",
    productName: "Chef's Kitchen Knife",
    sku: "KN-001",
    warehouseId: "2",
    warehouseName: "KST Main",
    quantity: 0,
    reservedQuantity: 0,
    availableQuantity: 0,
    reorderPoint: 20,
    maxStock: 100,
    unitCost: 9.25,
    totalValue: 0,
    lastRestocked: "2024-01-10T09:15:00Z",
    supplier: "SteelEdge Co",
    category: "Kitchen Knives",
    status: "out-of-stock",
  },
  {
    id: "inv-004",
    productId: "3",
    productName: "Wireless Phone Charger",
    sku: "CHAR-001",
    warehouseId: "1",
    warehouseName: "Mighty Mart",
    quantity: 42,
    reservedQuantity: 5,
    availableQuantity: 37,
    reorderPoint: 15,
    maxStock: 80,
    unitCost: 22.5,
    totalValue: 945.0,
    lastRestocked: "2024-01-22T16:20:00Z",
    supplier: "TechSupply Inc",
    category: "Electronics",
    status: "in-stock",
  },
  {
    id: "inv-005",
    productId: "10",
    productName: "Bluetooth Speaker",
    sku: "SPEAK-001",
    warehouseId: "2",
    warehouseName: "KST Main",
    quantity: 18,
    reservedQuantity: 3,
    availableQuantity: 15,
    reorderPoint: 20,
    maxStock: 60,
    unitCost: 35.0,
    totalValue: 630.0,
    lastRestocked: "2024-01-15T11:45:00Z",
    supplier: "AudioTech Ltd",
    category: "Electronics",
    status: "low-stock",
  },
  {
    id: "inv-006",
    productId: "7",
    productName: "Stainless Can Opener",
    sku: "CO-001",
    warehouseId: "1",
    warehouseName: "Mighty Mart",
    quantity: 125,
    reservedQuantity: 20,
    availableQuantity: 105,
    reorderPoint: 30,
    maxStock: 200,
    unitCost: 8.75,
    totalValue: 1093.75,
    lastRestocked: "2024-01-24T13:00:00Z",
    supplier: "KitchenTools Inc",
    category: "Can Opener",
    status: "in-stock",
  },
  {
    id: "inv-007",
    productId: "8",
    productName: "Laptop Stand",
    sku: "STAND-001",
    warehouseId: "2",
    warehouseName: "KST Main",
    quantity: 33,
    reservedQuantity: 7,
    availableQuantity: 26,
    reorderPoint: 10,
    maxStock: 50,
    unitCost: 18.0,
    totalValue: 594.0,
    lastRestocked: "2024-01-19T15:30:00Z",
    supplier: "OfficeSupply Plus",
    category: "Electronics",
    status: "in-stock",
  },
  {
    id: "inv-008",
    productId: "9",
    productName: "Water Bottle",
    sku: "BOTTLE-001",
    warehouseId: "1",
    warehouseName: "Mighty Mart",
    quantity: 8,
    reservedQuantity: 2,
    availableQuantity: 6,
    reorderPoint: 25,
    maxStock: 120,
    unitCost: 6.5,
    totalValue: 52.0,
    lastRestocked: "2024-01-12T08:45:00Z",
    supplier: "HydroGear Co",
    category: "Accessories",
    status: "low-stock",
  },
  {
    id: "inv-009",
    productId: "4",
    productName: "Artisan Notebook Set",
    sku: "STAT-001",
    warehouseId: "3",
    warehouseName: "Central Storage",
    quantity: 54,
    reservedQuantity: 4,
    availableQuantity: 50,
    reorderPoint: 20,
    maxStock: 140,
    unitCost: 18.0,
    totalValue: 972.0,
    lastRestocked: "2024-01-16T13:10:00Z",
    supplier: "PaperCraft Co",
    category: "Stationery",
    status: "in-stock",
  },
  {
    id: "inv-010",
    productId: "5",
    productName: "Bluetooth Headphones",
    sku: "ELEC-002",
    warehouseId: "3",
    warehouseName: "Central Storage",
    quantity: 0,
    reservedQuantity: 0,
    availableQuantity: 0,
    reorderPoint: 15,
    maxStock: 60,
    unitCost: 72.0,
    totalValue: 0,
    lastRestocked: "2024-01-21T09:40:00Z",
    supplier: "AudioCore Inc",
    category: "Electronics",
    status: "discontinued",
  },
];

const mockOrderProducts = [
  {
    id: 101,
    name: "Bamboo Chopping Board",
    sku: "CB-001",
    unitPrice: 1299,
    unitCogs: 620,
    trend: "up",
    image:
      "https://images.unsplash.com/photo-1544787219-7f47ccb76574?w=300&h=300&fit=crop",
    variantInfo: "Walnut / Large",
  },
  {
    id: 102,
    name: "Chef's Kitchen Knife",
    sku: "KN-001",
    unitPrice: 899,
    unitCogs: 760,
    trend: "flat",
    image:
      "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=300&h=300&fit=crop",
    variantInfo: "8-inch / Rosewood",
  },
  {
    id: 103,
    name: "Wireless Phone Charger",
    sku: "ELEC-001",
    unitPrice: 1499,
    unitCogs: 1550,
    trend: "down",
    image:
      "https://images.unsplash.com/photo-1586953208448-b95a79798f07?w=300&h=300&fit=crop",
    variantInfo: "Matte Black",
  },
  {
    id: 104,
    name: "Bluetooth Headphones",
    sku: "ELEC-002",
    unitPrice: 3499,
    unitCogs: 2400,
    trend: "flat",
    image:
      "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=300&h=300&fit=crop",
    variantInfo: "Midnight",
  },
  {
    id: 105,
    name: "Laptop Stand",
    sku: "STAND-001",
    unitPrice: 1599,
    unitCogs: 800,
    trend: "up",
    image:
      "https://images.unsplash.com/photo-1522199755839-a2bacb67c546?w=300&h=300&fit=crop",
    variantInfo: "Silver",
  },
  {
    id: 106,
    name: "Stainless Can Opener",
    sku: "CO-001",
    unitPrice: 499,
    unitCogs: 210,
    trend: "flat",
    image:
      "https://images.unsplash.com/photo-1600185365526-3a2ce3cdb9eb?w=300&h=300&fit=crop",
    variantInfo: "Soft Grip",
  },
  {
    id: 107,
    name: "Water Bottle",
    sku: "BOTTLE-001",
    unitPrice: 399,
    unitCogs: 360,
    trend: "down",
    image:
      "https://images.unsplash.com/photo-1526401485004-2fda9f6d44de?w=300&h=300&fit=crop",
    variantInfo: "Seafoam",
  },
  {
    id: 108,
    name: "Bluetooth Speaker",
    sku: "SPEAK-001",
    unitPrice: 2199,
    unitCogs: 1750,
    trend: "flat",
    image:
      "https://images.unsplash.com/photo-1518441902110-5c4f1c7d5ff6?w=300&h=300&fit=crop",
    variantInfo: "Charcoal",
  },
  {
    id: 109,
    name: "Artisan Notebook Set",
    sku: "STAT-001",
    unitPrice: 1199,
    unitCogs: null,
    trend: "flat",
    image:
      "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=300&h=300&fit=crop",
    variantInfo: "3-pack",
  },
];

const mockOrderCustomers = [
  {
    id: 201,
    name: "Ava Santos",
    email: "ava.santos@example.com",
    phone: "+63 917 555 0142",
    address: {
      street: "88 Mabini Street",
      barangay: "Poblacion",
      city: "Makati",
      province: "Metro Manila",
      region: "NCR",
      postalCode: "1200",
      country: "Philippines",
    },
  },
  {
    id: 202,
    name: "Liam Reyes",
    email: "liam.reyes@example.com",
    phone: "+63 905 112 7834",
    address: {
      street: "15 Session Road",
      barangay: "Legarda",
      city: "Baguio",
      province: "Benguet",
      region: "CAR",
      postalCode: "2600",
      country: "Philippines",
    },
  },
  {
    id: 203,
    name: "Nadia Cruz",
    email: "nadia.cruz@example.com",
    phone: "+63 932 441 7701",
    address: {
      street: "402 Rizal Avenue",
      barangay: "Malate",
      city: "Manila",
      province: "Metro Manila",
      region: "NCR",
      postalCode: "1004",
      country: "Philippines",
    },
  },
  {
    id: 204,
    name: "Ethan Lim",
    email: "ethan.lim@example.com",
    phone: "+63 918 300 2290",
    address: {
      street: "230 Governor Pack Road",
      barangay: "Kayang",
      city: "Baguio",
      province: "Benguet",
      region: "CAR",
      postalCode: "2600",
      country: "Philippines",
    },
  },
  {
    id: 205,
    name: "Mia Navarro",
    email: "mia.navarro@example.com",
    phone: "+63 917 882 3011",
    address: {
      street: "120 A. Bonifacio",
      barangay: "Balibago",
      city: "Angeles",
      province: "Pampanga",
      region: "Central Luzon",
      postalCode: "2009",
      country: "Philippines",
    },
  },
  {
    id: 206,
    name: "Noah Garcia",
    email: "noah.garcia@example.com",
    phone: "+63 925 778 5523",
    address: {
      street: "42 Roxas Blvd",
      barangay: "Intramuros",
      city: "Manila",
      province: "Metro Manila",
      region: "NCR",
      postalCode: "1002",
      country: "Philippines",
    },
  },
];

const buildOrderItem = (params: {
  id: number;
  product: (typeof mockOrderProducts)[number];
  quantity: number;
  isPersonalized?: boolean;
  isPreorder?: boolean;
  preorderMessage?: string;
  preorderQueuePosition?: number | null;
}): OrderItemResponse => {
  const lineTotal = params.product.unitPrice * params.quantity;
  const isPersonalized = Boolean(params.isPersonalized);
  const designName = isPersonalized ? "Custom Engraving" : "";
  const designPreview = isPersonalized
    ? "https://images.unsplash.com/photo-1515378791036-0648a3ef77b2?w=240&h=160&fit=crop"
    : "";
  const unitCogs = params.product.unitCogs;
  const cogsTotal =
    unitCogs != null ? Number((unitCogs * params.quantity).toFixed(2)) : null;

  return {
    id: params.id,
    product_id: params.product.id,
    product_name: params.product.name,
    product_image: params.product.image,
    variant_info: params.product.variantInfo,
    quantity: params.quantity,
    unit_price: params.product.unitPrice,
    line_total: lineTotal,
    is_personalized: isPersonalized,
    design_name: designName,
    design_preview_url: designPreview,
    design_payload: isPersonalized ? { font: "Garamond", style: "centered" } : {},
    is_preorder: params.isPreorder,
    preorder_message: params.preorderMessage || "",
    preorder_queue_position: params.preorderQueuePosition ?? null,
    cogs_unit_snapshot: unitCogs ?? null,
    cogs_total_snapshot: cogsTotal,
    cogs_locked_at: unitCogs != null ? "2026-04-01T00:00:00Z" : null,
    has_review: false,
  };
};

const getWeekIndex = (date: string) => {
  const day = Number(date.slice(8, 10));
  if (!Number.isFinite(day)) return 0;
  return Math.min(Math.floor((day - 1) / 7), 4);
};

const getTrendMultiplier = (trend: string, weekIndex: number) => {
  if (trend === "up") {
    return 1 + weekIndex * 0.35;
  }
  if (trend === "down") {
    return Math.max(0.35, 1.6 - weekIndex * 0.3);
  }
  return 1;
};

const pickOrderProduct = (index: number) => {
  const pattern = [0, 1, 2, 5, 3, 6, 4, 7, 8];
  const pick = pattern[index % pattern.length];
  return mockOrderProducts[pick];
};

const buildOrder = (params: {
  id: number;
  orderNumber: string;
  status: string;
  items: OrderItemResponse[];
  customer: (typeof mockOrderCustomers)[number];
  createdAt: string;
  paidAt?: string | null;
  shippedAt?: string | null;
  deliveredAt?: string | null;
  adminNotes?: string;
  customerNotes?: string;
}): AdminOrderResponse => {
  const subtotal = params.items.reduce((sum, item) => sum + item.line_total, 0);
  const shippingCost = subtotal >= 5000 ? 0 : 149;
  const total = subtotal + shippingCost;
  const address = params.customer.address;
  const fullAddress = `${address.street}, ${address.barangay}, ${address.city}, ${address.province}, ${address.region} ${address.postalCode}, ${address.country}`;
  const preorderItems = params.items.filter((item) => item.is_preorder);

  return {
    id: params.id,
    order_number: params.orderNumber,
    status: params.status,
    items: params.items,
    subtotal,
    shipping_cost: shippingCost,
    total,
    shipping_address_id: null,
    shipping_recipient_name: params.customer.name,
    shipping_phone: params.customer.phone,
    shipping_street_address: address.street,
    shipping_barangay: address.barangay,
    shipping_city: address.city,
    shipping_province: address.province,
    shipping_region: address.region,
    shipping_postal_code: address.postalCode,
    shipping_country: address.country,
    shipping_full_address: fullAddress,
    payment_method: "gcash",
    customer_notes: params.customerNotes || "",
    has_preorder_items: preorderItems.length > 0,
    preorder_items_count: preorderItems.length,
    in_stock_items_count: params.items.length - preorderItems.length,
    fulfillment_split:
      preorderItems.length > 0 && preorderItems.length < params.items.length
        ? "mixed"
        : preorderItems.length > 0
          ? "preorder_only"
          : "in_stock_only",
    preorder_confirmation: preorderItems.length > 0 ? "Customer notified" : "",
    created_at: params.createdAt,
    paid_at: params.paidAt ?? null,
    shipped_at: params.shippedAt ?? null,
    delivered_at: params.deliveredAt ?? null,
    user_id: params.customer.id,
    user_email: params.customer.email,
    user_name: params.customer.name,
    admin_notes: params.adminNotes || "",
    updated_at: params.deliveredAt || params.shippedAt || params.paidAt || params.createdAt,
  };
};

export const mockAdminOrders: AdminOrderResponse[] = (() => {
  const orders: AdminOrderResponse[] = [];
  const aprilDates: string[] = [];
  for (let day = 1; day <= 30; day += 1) {
    aprilDates.push(`2026-04-${String(day).padStart(2, "0")}`);
  }

  const statuses = [
    "delivered",
    "delivered",
    "delivered",
    "shipped",
    "processing",
    "paid",
    "pending",
    "cancelled",
    "refunded",
    "confirmed",
  ];

  let itemId = 5001;

  for (let i = 0; i < 52; i += 1) {
    const date = aprilDates[i % aprilDates.length];
    const hour = 9 + (i % 9);
    const minute = (i * 7) % 60;
    const createdAt = `${date}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00Z`;
    const status = statuses[i % statuses.length];
    const customer = mockOrderCustomers[i % mockOrderCustomers.length];
    const product = pickOrderProduct(i);
    const secondaryProduct = pickOrderProduct(i + 4);
    const isBulk = i % 11 === 0;
    const hasPreorder = i % 8 === 0;
    const weekIndex = getWeekIndex(date);
    const trendMultiplier = getTrendMultiplier(product.trend, weekIndex);
    const secondaryTrendMultiplier = getTrendMultiplier(
      secondaryProduct.trend,
      weekIndex,
    );

    const items: OrderItemResponse[] = [];
    const baseQty = isBulk ? 16 + (i % 5) * 4 : 1 + (i % 3);
    const quantity = Math.max(1, Math.round(baseQty * trendMultiplier));
    items.push(
      buildOrderItem({
        id: itemId++,
        product,
        quantity,
        isPersonalized: i % 4 === 0,
        isPreorder: hasPreorder,
        preorderMessage: hasPreorder ? "Made to order, ships in 10-14 days." : "",
        preorderQueuePosition: hasPreorder ? i + 12 : null,
      }),
    );

    if (isBulk || i % 3 === 0) {
      const secondaryBaseQty = isBulk ? 10 + (i % 3) * 4 : 1;
      const secondaryQty = Math.max(
        1,
        Math.round(secondaryBaseQty * secondaryTrendMultiplier),
      );
      items.push(
        buildOrderItem({
          id: itemId++,
          product: secondaryProduct,
          quantity: secondaryQty,
          isPersonalized: false,
        }),
      );
    }

    const paidAt = ["paid", "processing", "shipped", "delivered", "refunded"].includes(
      status,
    )
      ? `${date}T${String(Math.min(hour + 2, 23)).padStart(2, "0")}:15:00Z`
      : null;
    const shippedAt = ["shipped", "delivered"].includes(status)
      ? `${date}T${String(Math.min(hour + 4, 23)).padStart(2, "0")}:05:00Z`
      : null;
    const deliveredAt = status === "delivered"
      ? `${date}T${String(Math.min(hour + 7, 23)).padStart(2, "0")}:25:00Z`
      : null;

    orders.push(
      buildOrder({
        id: 9000 + i,
        orderNumber: `MM-APR-${String(i + 1).padStart(4, "0")}`,
        status,
        items,
        customer,
        createdAt,
        paidAt,
        shippedAt,
        deliveredAt,
        adminNotes: isBulk ? "Bulk order for corporate gifting." : "",
        customerNotes: hasPreorder
          ? "Please update me on preorder timeline."
          : i % 6 === 0
            ? "Deliver after 5 PM if possible."
            : "",
      }),
    );
  }

  return orders;
})();

export const mockWarehouseMovements: WarehouseInventoryMovement[] = [
  {
    id: 3001,
    inventory_item: 1,
    warehouse: 1,
    warehouse_name: "Mighty Mart",
    product: 101,
    sku: "CB-001",
    product_name: "Bamboo Chopping Board",
    movement_type: "receipt",
    quantity_delta: 40,
    quantity_after: 140,
    unit_cost_applied: 620,
    total_cost_delta: 24800,
    reference_type: "purchase_order",
    reference_id: "PO-APR-1402",
    notes: "Restocked from supplier shipment.",
    performed_by: 12,
    performed_by_name: "Marco Reyes",
    created_at: "2026-04-04T09:15:00Z",
  },
  {
    id: 3002,
    inventory_item: 2,
    warehouse: 2,
    warehouse_name: "KST Main",
    product: 101,
    sku: "CB-001",
    product_name: "Bamboo Chopping Board",
    movement_type: "transfer_in",
    quantity_delta: 30,
    quantity_after: 100,
    unit_cost_applied: 620,
    total_cost_delta: 18600,
    reference_type: "transfer",
    reference_id: "TO-APR-1001",
    notes: "Inbound transfer from Mighty Mart.",
    performed_by: 14,
    performed_by_name: "Lara Cruz",
    created_at: "2026-04-05T13:40:00Z",
  },
  {
    id: 3003,
    inventory_item: 3,
    warehouse: 2,
    warehouse_name: "KST Main",
    product: 102,
    sku: "KN-001",
    product_name: "Chef's Kitchen Knife",
    movement_type: "issue",
    quantity_delta: -6,
    quantity_after: 12,
    unit_cost_applied: 410,
    total_cost_delta: -2460,
    reference_type: "order_fulfillment",
    reference_id: "MM-APR-0023",
    notes: "Picked for outbound orders.",
    performed_by: 18,
    performed_by_name: "Jonas Lim",
    created_at: "2026-04-07T16:10:00Z",
  },
  {
    id: 3004,
    inventory_item: 4,
    warehouse: 1,
    warehouse_name: "Mighty Mart",
    product: 103,
    sku: "ELEC-001",
    product_name: "Wireless Phone Charger",
    movement_type: "adjustment",
    quantity_delta: -3,
    quantity_after: 39,
    unit_cost_applied: 920,
    total_cost_delta: -2760,
    reference_type: "cycle_count",
    reference_id: "CC-APR-011",
    notes: "Cycle count adjustment.",
    performed_by: 17,
    performed_by_name: "Dana Ortiz",
    created_at: "2026-04-10T10:05:00Z",
  },
  {
    id: 3005,
    inventory_item: 6,
    warehouse: 1,
    warehouse_name: "Mighty Mart",
    product: 106,
    sku: "CO-001",
    product_name: "Stainless Can Opener",
    movement_type: "receipt",
    quantity_delta: 80,
    quantity_after: 205,
    unit_cost_applied: 210,
    total_cost_delta: 16800,
    reference_type: "purchase_order",
    reference_id: "PO-APR-1410",
    notes: "Supplier top-up.",
    performed_by: 22,
    performed_by_name: "Hazel Tan",
    created_at: "2026-04-12T08:25:00Z",
  },
  {
    id: 3006,
    inventory_item: 9,
    warehouse: 3,
    warehouse_name: "Central Storage",
    product: 104,
    sku: "STAT-001",
    product_name: "Artisan Notebook Set",
    movement_type: "transfer_in",
    quantity_delta: 25,
    quantity_after: 79,
    unit_cost_applied: 680,
    total_cost_delta: 17000,
    reference_type: "transfer",
    reference_id: "TO-APR-1003",
    notes: "Overflow intake from KST Main.",
    performed_by: 19,
    performed_by_name: "Rene Pascual",
    created_at: "2026-04-14T14:30:00Z",
  },
  {
    id: 3007,
    inventory_item: 7,
    warehouse: 2,
    warehouse_name: "KST Main",
    product: 105,
    sku: "STAND-001",
    product_name: "Laptop Stand",
    movement_type: "issue",
    quantity_delta: -4,
    quantity_after: 29,
    unit_cost_applied: 750,
    total_cost_delta: -3000,
    reference_type: "order_fulfillment",
    reference_id: "MM-APR-0031",
    notes: "Picked for order MM-APR-0031.",
    performed_by: 21,
    performed_by_name: "Tina Ong",
    created_at: "2026-04-18T11:45:00Z",
  },
  {
    id: 3008,
    inventory_item: 8,
    warehouse: 1,
    warehouse_name: "Mighty Mart",
    product: 107,
    sku: "BOTTLE-001",
    product_name: "Water Bottle",
    movement_type: "adjustment",
    quantity_delta: 6,
    quantity_after: 14,
    unit_cost_applied: 180,
    total_cost_delta: 1080,
    reference_type: "stocktake",
    reference_id: "ST-APR-021",
    notes: "Counted surplus units.",
    performed_by: 16,
    performed_by_name: "Isabel Cho",
    created_at: "2026-04-21T15:20:00Z",
  },
  {
    id: 3009,
    inventory_item: 10,
    warehouse: 3,
    warehouse_name: "Central Storage",
    product: 104,
    sku: "ELEC-002",
    product_name: "Bluetooth Headphones",
    movement_type: "transfer_out",
    quantity_delta: -5,
    quantity_after: 7,
    unit_cost_applied: 1850,
    total_cost_delta: -9250,
    reference_type: "transfer",
    reference_id: "TO-APR-1004",
    notes: "Transfer to KST Main for promo.",
    performed_by: 15,
    performed_by_name: "Kevin Yu",
    created_at: "2026-04-24T09:55:00Z",
  },
  {
    id: 3010,
    inventory_item: 4,
    warehouse: 1,
    warehouse_name: "Mighty Mart",
    product: 103,
    sku: "ELEC-001",
    product_name: "Wireless Phone Charger",
    movement_type: "issue",
    quantity_delta: -12,
    quantity_after: 27,
    unit_cost_applied: 920,
    total_cost_delta: -11040,
    reference_type: "bulk_order",
    reference_id: "MM-APR-0041",
    notes: "Bulk fulfillment for corporate order.",
    performed_by: 20,
    performed_by_name: "Gia Soriano",
    created_at: "2026-04-27T13:05:00Z",
  },
];

export const mockTransferOrders: TransferOrder[] = [
  {
    id: 1101,
    movement_number: "PM-APR-1001",
    transfer_number: "TO-APR-1001",
    document_type: "product_movement",
    status: "pending_approval",
    source_warehouse: 1,
    source_warehouse_name: "Mighty Mart",
    destination_warehouse: 2,
    destination_warehouse_name: "KST Main",
    reason_code: "restock",
    notes: "Replenish fast-moving boards.",
    requested_by: 12,
    requested_by_name: "Marco Reyes",
    approved_by: null,
    approved_by_name: "",
    shipped_by: null,
    shipped_by_name: "",
    received_by: null,
    received_by_name: "",
    submitted_at: "2026-04-04T11:05:00Z",
    approved_at: null,
    shipped_at: null,
    received_at: null,
    total_requested_quantity: 60,
    total_approved_quantity: 0,
    total_shipped_quantity: 0,
    total_received_quantity: 0,
    lines: [
      {
        id: 2101,
        source_inventory_item: 1,
        product: 101,
        sku: "CB-001",
        product_name: "Bamboo Chopping Board",
        requested_quantity: 60,
        approved_quantity: 0,
        shipped_quantity: 0,
        received_quantity: 0,
        outstanding_to_ship: 60,
        outstanding_to_receive: 60,
        variance_quantity: 0,
        unit_cost_snapshot_at_ship: 620,
        notes: "Priority transfer",
        created_at: "2026-04-04T10:50:00Z",
        updated_at: "2026-04-04T10:50:00Z",
      },
    ],
    status_history: [
      {
        id: 3101,
        from_status: "draft",
        to_status: "pending_approval",
        changed_by: 12,
        changed_by_name: "Marco Reyes",
        notes: "Submitted for approval",
        metadata: { channel: "admin" },
        created_at: "2026-04-04T11:05:00Z",
      },
    ],
    created_at: "2026-04-04T10:35:00Z",
    updated_at: "2026-04-04T11:05:00Z",
  },
  {
    id: 1102,
    movement_number: "PM-APR-1002",
    transfer_number: "TO-APR-1002",
    document_type: "product_movement",
    status: "approved",
    source_warehouse: 1,
    source_warehouse_name: "Mighty Mart",
    destination_warehouse: 2,
    destination_warehouse_name: "KST Main",
    reason_code: "promo",
    notes: "Prep for weekend flash sale.",
    requested_by: 18,
    requested_by_name: "Jonas Lim",
    approved_by: 9,
    approved_by_name: "Carmen Lee",
    shipped_by: null,
    shipped_by_name: "",
    received_by: null,
    received_by_name: "",
    submitted_at: "2026-04-09T08:20:00Z",
    approved_at: "2026-04-09T09:05:00Z",
    shipped_at: null,
    received_at: null,
    total_requested_quantity: 40,
    total_approved_quantity: 40,
    total_shipped_quantity: 0,
    total_received_quantity: 0,
    lines: [
      {
        id: 2102,
        source_inventory_item: 4,
        product: 103,
        sku: "ELEC-001",
        product_name: "Wireless Phone Charger",
        requested_quantity: 20,
        approved_quantity: 20,
        shipped_quantity: 0,
        received_quantity: 0,
        outstanding_to_ship: 20,
        outstanding_to_receive: 20,
        variance_quantity: 0,
        unit_cost_snapshot_at_ship: 920,
        notes: "",
        created_at: "2026-04-09T08:10:00Z",
        updated_at: "2026-04-09T09:05:00Z",
      },
      {
        id: 2103,
        source_inventory_item: 6,
        product: 106,
        sku: "CO-001",
        product_name: "Stainless Can Opener",
        requested_quantity: 20,
        approved_quantity: 20,
        shipped_quantity: 0,
        received_quantity: 0,
        outstanding_to_ship: 20,
        outstanding_to_receive: 20,
        variance_quantity: 0,
        unit_cost_snapshot_at_ship: 210,
        notes: "",
        created_at: "2026-04-09T08:10:00Z",
        updated_at: "2026-04-09T09:05:00Z",
      },
    ],
    status_history: [
      {
        id: 3102,
        from_status: "draft",
        to_status: "pending_approval",
        changed_by: 18,
        changed_by_name: "Jonas Lim",
        notes: "Submitted",
        metadata: { channel: "admin" },
        created_at: "2026-04-09T08:20:00Z",
      },
      {
        id: 3103,
        from_status: "pending_approval",
        to_status: "approved",
        changed_by: 9,
        changed_by_name: "Carmen Lee",
        notes: "Approved for sale prep",
        metadata: { channel: "admin" },
        created_at: "2026-04-09T09:05:00Z",
      },
    ],
    created_at: "2026-04-09T08:00:00Z",
    updated_at: "2026-04-09T09:05:00Z",
  },
  {
    id: 1103,
    movement_number: "PM-APR-1003",
    transfer_number: "TO-APR-1003",
    document_type: "product_movement",
    status: "in_transit",
    source_warehouse: 2,
    source_warehouse_name: "KST Main",
    destination_warehouse: 3,
    destination_warehouse_name: "Central Storage",
    reason_code: "overflow",
    notes: "Move slow movers to storage.",
    requested_by: 21,
    requested_by_name: "Tina Ong",
    approved_by: 9,
    approved_by_name: "Carmen Lee",
    shipped_by: 14,
    shipped_by_name: "Lara Cruz",
    received_by: null,
    received_by_name: "",
    submitted_at: "2026-04-12T09:00:00Z",
    approved_at: "2026-04-12T10:15:00Z",
    shipped_at: "2026-04-13T07:40:00Z",
    received_at: null,
    total_requested_quantity: 35,
    total_approved_quantity: 35,
    total_shipped_quantity: 35,
    total_received_quantity: 0,
    lines: [
      {
        id: 2104,
        source_inventory_item: 9,
        product: 104,
        sku: "STAT-001",
        product_name: "Artisan Notebook Set",
        requested_quantity: 35,
        approved_quantity: 35,
        shipped_quantity: 35,
        received_quantity: 0,
        outstanding_to_ship: 0,
        outstanding_to_receive: 35,
        variance_quantity: 0,
        unit_cost_snapshot_at_ship: 680,
        notes: "",
        created_at: "2026-04-12T08:50:00Z",
        updated_at: "2026-04-13T07:40:00Z",
      },
    ],
    status_history: [
      {
        id: 3104,
        from_status: "draft",
        to_status: "pending_approval",
        changed_by: 21,
        changed_by_name: "Tina Ong",
        notes: "Submitted",
        metadata: { channel: "admin" },
        created_at: "2026-04-12T09:00:00Z",
      },
      {
        id: 3105,
        from_status: "pending_approval",
        to_status: "approved",
        changed_by: 9,
        changed_by_name: "Carmen Lee",
        notes: "Approved",
        metadata: { channel: "admin" },
        created_at: "2026-04-12T10:15:00Z",
      },
      {
        id: 3106,
        from_status: "approved",
        to_status: "in_transit",
        changed_by: 14,
        changed_by_name: "Lara Cruz",
        notes: "Truck departed",
        metadata: { carrier: "Fleet-12" },
        created_at: "2026-04-13T07:40:00Z",
      },
    ],
    created_at: "2026-04-12T08:30:00Z",
    updated_at: "2026-04-13T07:40:00Z",
  },
  {
    id: 1104,
    movement_number: "PM-APR-1004",
    transfer_number: "TO-APR-1004",
    document_type: "product_movement",
    status: "partially_received",
    source_warehouse: 3,
    source_warehouse_name: "Central Storage",
    destination_warehouse: 2,
    destination_warehouse_name: "KST Main",
    reason_code: "promo",
    notes: "Move headphones for influencer drop.",
    requested_by: 19,
    requested_by_name: "Rene Pascual",
    approved_by: 9,
    approved_by_name: "Carmen Lee",
    shipped_by: 15,
    shipped_by_name: "Kevin Yu",
    received_by: 18,
    received_by_name: "Jonas Lim",
    submitted_at: "2026-04-19T09:10:00Z",
    approved_at: "2026-04-19T10:00:00Z",
    shipped_at: "2026-04-20T08:30:00Z",
    received_at: "2026-04-21T15:20:00Z",
    total_requested_quantity: 12,
    total_approved_quantity: 12,
    total_shipped_quantity: 12,
    total_received_quantity: 8,
    lines: [
      {
        id: 2105,
        source_inventory_item: 10,
        product: 104,
        sku: "ELEC-002",
        product_name: "Bluetooth Headphones",
        requested_quantity: 12,
        approved_quantity: 12,
        shipped_quantity: 12,
        received_quantity: 8,
        outstanding_to_ship: 0,
        outstanding_to_receive: 4,
        variance_quantity: 4,
        unit_cost_snapshot_at_ship: 1850,
        notes: "4 units missing on arrival",
        created_at: "2026-04-19T08:55:00Z",
        updated_at: "2026-04-21T15:20:00Z",
      },
    ],
    status_history: [
      {
        id: 3107,
        from_status: "draft",
        to_status: "pending_approval",
        changed_by: 19,
        changed_by_name: "Rene Pascual",
        notes: "Submitted",
        metadata: { channel: "admin" },
        created_at: "2026-04-19T09:10:00Z",
      },
      {
        id: 3108,
        from_status: "pending_approval",
        to_status: "approved",
        changed_by: 9,
        changed_by_name: "Carmen Lee",
        notes: "Approved",
        metadata: { channel: "admin" },
        created_at: "2026-04-19T10:00:00Z",
      },
      {
        id: 3109,
        from_status: "approved",
        to_status: "in_transit",
        changed_by: 15,
        changed_by_name: "Kevin Yu",
        notes: "Shipped",
        metadata: { carrier: "Fleet-07" },
        created_at: "2026-04-20T08:30:00Z",
      },
      {
        id: 3110,
        from_status: "in_transit",
        to_status: "partially_received",
        changed_by: 18,
        changed_by_name: "Jonas Lim",
        notes: "Partial receipt",
        metadata: { received: 8 },
        created_at: "2026-04-21T15:20:00Z",
      },
    ],
    created_at: "2026-04-19T08:40:00Z",
    updated_at: "2026-04-21T15:20:00Z",
  },
  {
    id: 1105,
    movement_number: "PM-APR-1005",
    transfer_number: "TO-APR-1005",
    document_type: "product_movement",
    status: "completed",
    source_warehouse: 1,
    source_warehouse_name: "Mighty Mart",
    destination_warehouse: 2,
    destination_warehouse_name: "KST Main",
    reason_code: "restock",
    notes: "Restock bottles for summer campaign.",
    requested_by: 12,
    requested_by_name: "Marco Reyes",
    approved_by: 9,
    approved_by_name: "Carmen Lee",
    shipped_by: 20,
    shipped_by_name: "Gia Soriano",
    received_by: 18,
    received_by_name: "Jonas Lim",
    submitted_at: "2026-04-23T09:00:00Z",
    approved_at: "2026-04-23T10:05:00Z",
    shipped_at: "2026-04-24T07:50:00Z",
    received_at: "2026-04-24T15:30:00Z",
    total_requested_quantity: 80,
    total_approved_quantity: 80,
    total_shipped_quantity: 80,
    total_received_quantity: 80,
    lines: [
      {
        id: 2106,
        source_inventory_item: 8,
        product: 107,
        sku: "BOTTLE-001",
        product_name: "Water Bottle",
        requested_quantity: 80,
        approved_quantity: 80,
        shipped_quantity: 80,
        received_quantity: 80,
        outstanding_to_ship: 0,
        outstanding_to_receive: 0,
        variance_quantity: 0,
        unit_cost_snapshot_at_ship: 180,
        notes: "",
        created_at: "2026-04-23T08:40:00Z",
        updated_at: "2026-04-24T15:30:00Z",
      },
    ],
    status_history: [
      {
        id: 3111,
        from_status: "draft",
        to_status: "pending_approval",
        changed_by: 12,
        changed_by_name: "Marco Reyes",
        notes: "Submitted",
        metadata: { channel: "admin" },
        created_at: "2026-04-23T09:00:00Z",
      },
      {
        id: 3112,
        from_status: "pending_approval",
        to_status: "approved",
        changed_by: 9,
        changed_by_name: "Carmen Lee",
        notes: "Approved",
        metadata: { channel: "admin" },
        created_at: "2026-04-23T10:05:00Z",
      },
      {
        id: 3113,
        from_status: "approved",
        to_status: "in_transit",
        changed_by: 20,
        changed_by_name: "Gia Soriano",
        notes: "Dispatched",
        metadata: { carrier: "Fleet-09" },
        created_at: "2026-04-24T07:50:00Z",
      },
      {
        id: 3114,
        from_status: "in_transit",
        to_status: "completed",
        changed_by: 18,
        changed_by_name: "Jonas Lim",
        notes: "Received in full",
        metadata: { received: 80 },
        created_at: "2026-04-24T15:30:00Z",
      },
    ],
    created_at: "2026-04-23T08:30:00Z",
    updated_at: "2026-04-24T15:30:00Z",
  },
];

const parseOrderDate = (value: string | null | undefined) => {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const formatDateKey = (value: Date) => {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const percentDelta = (current: number, previous: number) => {
  if (previous <= 0) return current > 0 ? 100 : 0;
  return Number((((current - previous) / previous) * 100).toFixed(1));
};

const statusCycle: Array<User["status"]> = [
  "active",
  "active",
  "active",
  "inactive",
  "suspended",
  "active",
];

const mockStaffUsers: User[] = [
  {
    id: "901",
    name: "Carmen Lee",
    email: "carmen.lee@kst.com",
    avatar: "https://i.pravatar.cc/150?img=32",
    status: "active",
    role: "admin",
    createdAt: "2024-01-05T09:00:00Z",
    updatedAt: "2026-04-28T12:30:00Z",
    lastLogin: "2026-04-28T12:30:00Z",
    totalOrders: 0,
    totalSpent: 0,
  },
  {
    id: "902",
    name: "Marco Reyes",
    email: "marco.reyes@kst.com",
    avatar: "https://i.pravatar.cc/150?img=41",
    status: "active",
    role: "manager",
    createdAt: "2024-03-12T10:15:00Z",
    updatedAt: "2026-04-28T09:15:00Z",
    lastLogin: "2026-04-28T09:15:00Z",
    totalOrders: 0,
    totalSpent: 0,
    assignedWarehouseIds: ["1"],
  },
];

const buildConnectedUsers = (): User[] => {
  const statsByUser = new Map<
    number,
    {
      totalOrders: number;
      deliveredOrders: number;
      cancelledOrders: number;
      totalSpent: number;
      firstOrderAt: string | null;
      lastOrderAt: string | null;
    }
  >();

  for (const order of mockAdminOrders) {
    const userId = typeof order.user_id === "number" ? order.user_id : null;
    if (userId == null) continue;
    const current = statsByUser.get(userId) || {
      totalOrders: 0,
      deliveredOrders: 0,
      cancelledOrders: 0,
      totalSpent: 0,
      firstOrderAt: null,
      lastOrderAt: null,
    };

    current.totalOrders += 1;
    if (String(order.status).toLowerCase() === "delivered") {
      current.deliveredOrders += 1;
      current.totalSpent += order.total || 0;
    }
    if (["cancelled", "refunded"].includes(String(order.status).toLowerCase())) {
      current.cancelledOrders += 1;
    }

    const createdAt = order.created_at || null;
    if (createdAt) {
      if (!current.firstOrderAt || createdAt < current.firstOrderAt) {
        current.firstOrderAt = createdAt;
      }
      if (!current.lastOrderAt || createdAt > current.lastOrderAt) {
        current.lastOrderAt = createdAt;
      }
    }

    statsByUser.set(userId, current);
  }

  const customers: User[] = mockOrderCustomers.map((customer, index) => {
    const stats = statsByUser.get(customer.id) || {
      totalOrders: 0,
      deliveredOrders: 0,
      cancelledOrders: 0,
      totalSpent: 0,
      firstOrderAt: "2026-04-01T09:00:00Z",
      lastOrderAt: "2026-04-15T09:00:00Z",
    };

    const createdAt = stats.firstOrderAt || "2026-04-01T09:00:00Z";
    const updatedAt = stats.lastOrderAt || createdAt;

    return {
      id: String(customer.id),
      name: customer.name,
      email: customer.email,
      avatar: `https://i.pravatar.cc/150?img=${index + 5}`,
      status: statusCycle[index % statusCycle.length],
      role: "customer",
      createdAt,
      updatedAt,
      lastLogin: updatedAt,
      totalOrders: stats.totalOrders,
      completedOrders: stats.deliveredOrders,
      cancelledOrders: stats.cancelledOrders,
      totalSpent: Number(stats.totalSpent.toFixed(2)),
      phoneNumber: customer.phone,
      address: {
        street: customer.address.street,
        city: customer.address.city,
        state: customer.address.province,
        zipCode: customer.address.postalCode,
        country: customer.address.country,
      },
    };
  });

  return [...customers, ...mockStaffUsers];
};

const buildConnectedDashboardStats = (users: User[]): DashboardStats => {
  const deliveredOrders = mockAdminOrders.filter(
    (order) => String(order.status).toLowerCase() === "delivered",
  );
  const totalSales = deliveredOrders.length;
  const revenue = deliveredOrders.reduce((sum, order) => sum + (order.total || 0), 0);
  const activeUsers = users.filter((user) => user.status === "active").length;

  const orderDates = deliveredOrders
    .map((order) => parseOrderDate(order.created_at))
    .filter((value): value is Date => Boolean(value));
  const latestDate = orderDates.length
    ? new Date(Math.max(...orderDates.map((d) => d.getTime())))
    : new Date("2026-04-30T00:00:00Z");
  const currentStart = new Date(latestDate);
  currentStart.setDate(currentStart.getDate() - 7);
  const previousStart = new Date(currentStart);
  previousStart.setDate(previousStart.getDate() - 7);

  const currentOrders = deliveredOrders.filter((order) => {
    const date = parseOrderDate(order.created_at);
    return Boolean(date && date >= currentStart && date <= latestDate);
  });
  const previousOrders = deliveredOrders.filter((order) => {
    const date = parseOrderDate(order.created_at);
    return Boolean(date && date >= previousStart && date < currentStart);
  });

  const currentRevenue = currentOrders.reduce((sum, order) => sum + (order.total || 0), 0);
  const previousRevenue = previousOrders.reduce((sum, order) => sum + (order.total || 0), 0);

  const productDates = mockProducts
    .map((product) => parseOrderDate(product.createdAt || product.updatedAt))
    .filter((value): value is Date => Boolean(value));
  const productLatest = productDates.length
    ? new Date(Math.max(...productDates.map((d) => d.getTime())))
    : latestDate;
  const productCurrentStart = new Date(productLatest);
  productCurrentStart.setDate(productCurrentStart.getDate() - 30);
  const productPreviousStart = new Date(productCurrentStart);
  productPreviousStart.setDate(productPreviousStart.getDate() - 30);

  const currentProducts = mockProducts.filter((product) => {
    const date = parseOrderDate(product.createdAt || product.updatedAt);
    return Boolean(date && date >= productCurrentStart && date <= productLatest);
  }).length;
  const previousProducts = mockProducts.filter((product) => {
    const date = parseOrderDate(product.createdAt || product.updatedAt);
    return Boolean(date && date >= productPreviousStart && date < productCurrentStart);
  }).length;

  const userDates = users
    .map((user) => parseOrderDate(user.createdAt))
    .filter((value): value is Date => Boolean(value));
  const userLatest = userDates.length
    ? new Date(Math.max(...userDates.map((d) => d.getTime())))
    : latestDate;
  const userCurrentStart = new Date(userLatest);
  userCurrentStart.setDate(userCurrentStart.getDate() - 30);
  const userPreviousStart = new Date(userCurrentStart);
  userPreviousStart.setDate(userPreviousStart.getDate() - 30);

  const currentUsers = users.filter((user) => {
    const date = parseOrderDate(user.createdAt);
    return Boolean(date && date >= userCurrentStart && date <= userLatest);
  }).length;
  const previousUsers = users.filter((user) => {
    const date = parseOrderDate(user.createdAt);
    return Boolean(date && date >= userPreviousStart && date < userCurrentStart);
  }).length;

  return {
    totalProducts: mockProducts.length,
    totalSales,
    revenue: Number(revenue.toFixed(2)),
    activeUsers,
    salesGrowth: percentDelta(currentOrders.length, previousOrders.length),
    revenueGrowth: percentDelta(currentRevenue, previousRevenue),
    productsGrowth: percentDelta(currentProducts, previousProducts),
    usersGrowth: percentDelta(currentUsers, previousUsers),
  };
};

const buildConnectedSalesData = (): SalesData[] => {
  const deliveredOrders = mockAdminOrders.filter(
    (order) => String(order.status).toLowerCase() === "delivered",
  );
  const dateBuckets = new Map<string, { sales: number; revenue: number }>();

  for (const order of deliveredOrders) {
    const date = parseOrderDate(order.created_at);
    if (!date) continue;
    const key = formatDateKey(date);
    const bucket = dateBuckets.get(key) || { sales: 0, revenue: 0 };
    bucket.sales += 1;
    bucket.revenue += order.total || 0;
    dateBuckets.set(key, bucket);
  }

  const sortedKeys = Array.from(dateBuckets.keys()).sort();
  const recentKeys = sortedKeys.slice(-7);

  return recentKeys.map((key) => ({
    date: key,
    sales: dateBuckets.get(key)?.sales || 0,
    revenue: Number((dateBuckets.get(key)?.revenue || 0).toFixed(2)),
  }));
};

const buildConnectedRecentActivity = (): RecentActivity[] => {
  const sortedOrders = [...mockAdminOrders].sort((a, b) => {
    const aTime = parseOrderDate(a.created_at)?.getTime() ?? 0;
    const bTime = parseOrderDate(b.created_at)?.getTime() ?? 0;
    return bTime - aTime;
  });
  const orderActivities = sortedOrders.slice(0, 5).map((order, index) => {
    const status: RecentActivity["status"] = ["cancelled", "refunded"].includes(
      String(order.status).toLowerCase(),
    )
      ? "warning"
      : "success";

    return {
      id: `order-${index + 1}`,
      type: "order" as const,
      message: `Order ${order.order_number} ${String(order.status).toLowerCase()}`,
      timestamp: order.created_at,
      user: order.user_name || order.shipping_recipient_name || "Customer",
      status,
    };
  });

  const lowStockItem = mockInventoryItems.find(
    (item) => item.status === "low-stock" || item.status === "out-of-stock",
  );

  const activity: RecentActivity[] = [...orderActivities];
  if (lowStockItem) {
    activity.push({
      id: "inventory-1",
      type: "product",
      message: `Low stock alert for ${lowStockItem.productName}`,
      timestamp: "2026-04-26T09:10:00Z",
      user: "Inventory Bot",
      status: "warning",
    });
  }
  activity.push({
    id: "system-1",
    type: "system",
    message: "Weekly pricing sync completed",
    timestamp: "2026-04-25T15:45:00Z",
    user: "Pricing Engine",
    status: "info",
  });

  return activity.slice(0, 8);
};

const buildConnectedNotifications = (): NotificationItem[] => {
  const recentOrder = mockAdminOrders.find(
    (order) => String(order.status).toLowerCase() === "pending",
  );
  const transferReady = mockTransferOrders.find(
    (transfer) => transfer.status === "approved",
  );
  const lowStockItem = mockInventoryItems.find(
    (item) => item.status === "low-stock" || item.status === "out-of-stock",
  );

  const notifications: NotificationItem[] = [];
  if (lowStockItem) {
    notifications.push({
      id: "notif-1",
      title: "Low Stock Alert",
      message: `${lowStockItem.productName} is running low on stock`,
      type: "warning",
      timestamp: "2026-04-26T08:10:00Z",
      read: false,
    });
  }
  if (recentOrder) {
    notifications.push({
      id: "notif-2",
      title: "New Order",
      message: `Order ${recentOrder.order_number} requires confirmation`,
      type: "success",
      timestamp: recentOrder.created_at,
      read: false,
    });
  }
  if (transferReady) {
    notifications.push({
      id: "notif-3",
      title: "Transfer Ready",
      message: `Transfer ${transferReady.transfer_number} is approved and ready`,
      type: "info",
      timestamp: transferReady.approved_at || transferReady.created_at,
      read: true,
    });
  }
  notifications.push({
    id: "notif-4",
    title: "System Update",
    message: "Analytics snapshot refreshed",
    type: "info",
    timestamp: "2026-04-25T18:00:00Z",
    read: true,
  });

  return notifications;
};

export const mockConnectedUsers = buildConnectedUsers();
export const mockConnectedDashboardStats = buildConnectedDashboardStats(
  mockConnectedUsers,
);
export const mockConnectedSalesData = buildConnectedSalesData();
export const mockConnectedRecentActivity = buildConnectedRecentActivity();
export const mockConnectedNotifications = buildConnectedNotifications();

export const mockDashboardStats = mockConnectedDashboardStats;
export const mockSalesData = mockConnectedSalesData;
export const mockRecentActivity = mockConnectedRecentActivity;
export const mockNotifications = mockConnectedNotifications;
export const mockUsers = mockConnectedUsers;

export const mockTestimonials: Testimonial[] = [
  {
    id: "1",
    customerName: "Sarah Johnson",
    customerEmail: "sarah.j@example.com",
    customerAvatar: "https://i.pravatar.cc/150?img=1",
    rating: 5,
    title: "Amazing Quality!",
    comment:
      "I absolutely love the chopping board I ordered. The wood quality is exceptional and it's held up beautifully. Highly recommend!",
    productId: "1",
    productName: "Bamboo Chopping Board",
    isApproved: true,
    showOnLandingPage: true,
    createdAt: "2024-01-20T14:30:00Z",
    updatedAt: "2024-01-20T15:00:00Z",
    status: "approved",
  },
  {
    id: "2",
    customerName: "Mike Chen",
    customerEmail: "mike.chen@example.com",
    customerAvatar: "https://i.pravatar.cc/150?img=12",
    rating: 5,
    title: "Perfect Gift!",
    comment:
      "Ordered personalized chopping boards for my team. Everyone loved them! Fast shipping and great customer service. Will definitely order again.",
    productId: "1",
    productName: "Bamboo Chopping Board",
    isApproved: true,
    showOnLandingPage: true,
    createdAt: "2024-01-18T10:15:00Z",
    updatedAt: "2024-01-18T11:00:00Z",
    status: "approved",
  },
  {
    id: "3",
    customerName: "Emily Rodriguez",
    customerEmail: "emily.r@example.com",
    customerAvatar: "https://i.pravatar.cc/150?img=5",
    rating: 4,
    title: "Great Experience",
    comment:
      "The kitchen knife is sharp and the design looks great. Only wish it came in more handle options. Overall very satisfied with my purchase.",
    productId: "2",
    productName: "Chef's Kitchen Knife",
    isApproved: true,
    showOnLandingPage: true,
    createdAt: "2024-01-17T09:20:00Z",
    updatedAt: "2024-01-17T10:00:00Z",
    status: "approved",
  },
  {
    id: "4",
    customerName: "David Kim",
    customerEmail: "david.k@example.com",
    customerAvatar: "https://i.pravatar.cc/150?img=8",
    rating: 2,
    title: "Not what I expected",
    comment:
      "The product took longer to arrive than promised and the quality wasn't as good as shown in the pictures. Disappointed with this purchase.",
    productId: "3",
    productName: "Wireless Phone Charger",
    isApproved: true,
    showOnLandingPage: false,
    createdAt: "2024-01-16T16:45:00Z",
    updatedAt: "2024-01-16T17:00:00Z",
    status: "approved",
  },
  {
    id: "5",
    customerName: "Jessica Williams",
    customerEmail: "jessica.w@example.com",
    customerAvatar: "https://i.pravatar.cc/150?img=9",
    rating: 5,
    title: "Best Purchase Ever!",
    comment:
      "I can't say enough good things about this company. The customization options are amazing and the final product exceeded my expectations!",
    isApproved: true,
    showOnLandingPage: true,
    createdAt: "2024-01-15T13:30:00Z",
    updatedAt: "2024-01-15T14:00:00Z",
    status: "approved",
  },
  {
    id: "6",
    customerName: "Robert Taylor",
    customerEmail: "robert.t@example.com",
    customerAvatar: "https://i.pravatar.cc/150?img=13",
    rating: 1,
    title: "Very Disappointing",
    comment:
      "Product arrived damaged and customer service was unhelpful. Would not recommend this to anyone. Complete waste of money.",
    productId: "2",
    productName: "Chef's Kitchen Knife",
    isApproved: true,
    showOnLandingPage: false,
    createdAt: "2024-01-14T11:20:00Z",
    updatedAt: "2024-01-14T12:00:00Z",
    status: "approved",
  },
  {
    id: "7",
    customerName: "Amanda Davis",
    customerEmail: "amanda.d@example.com",
    customerAvatar: "https://i.pravatar.cc/150?img=10",
    rating: 4,
    title: "Good Quality",
    comment:
      "Nice product overall. The customization was easy and the final result looks professional. Shipping could be faster though.",
    productId: "1",
    productName: "Bamboo Chopping Board",
    isApproved: true,
    showOnLandingPage: true,
    createdAt: "2024-01-13T08:45:00Z",
    updatedAt: "2024-01-13T09:30:00Z",
    status: "approved",
  },
  {
    id: "8",
    customerName: "James Wilson",
    customerEmail: "james.w@example.com",
    customerAvatar: "https://i.pravatar.cc/150?img=14",
    rating: 3,
    title: "Average Experience",
    comment:
      "The product is okay but nothing special. For the price, I expected better quality. It's functional but not impressive.",
    isApproved: true,
    showOnLandingPage: false,
    createdAt: "2024-01-12T15:10:00Z",
    updatedAt: "2024-01-12T16:00:00Z",
    status: "approved",
  },
  {
    id: "9",
    customerName: "Lisa Anderson",
    customerEmail: "lisa.a@example.com",
    customerAvatar: "https://i.pravatar.cc/150?img=6",
    rating: 5,
    title: "Fantastic Service!",
    comment:
      "From ordering to delivery, everything was perfect. The product quality is top-notch and the customer service team was very helpful. Will buy again!",
    isApproved: true,
    showOnLandingPage: true,
    createdAt: "2024-01-11T12:30:00Z",
    updatedAt: "2024-01-11T13:00:00Z",
    status: "approved",
  },
  {
    id: "10",
    customerName: "Tom Harris",
    customerEmail: "tom.h@example.com",
    rating: 4,
    title: "Solid Product",
    comment:
      "Really happy with my purchase! The design came out exactly as I wanted. Only minor issue was the packaging could be better.",
    productId: "1",
    productName: "Bamboo Chopping Board",
    isApproved: false,
    showOnLandingPage: false,
    createdAt: "2024-01-10T10:00:00Z",
    updatedAt: "2024-01-10T10:00:00Z",
    status: "pending",
  },
];
