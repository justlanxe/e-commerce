import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Button } from "../../components/ui/button";
import {
  ArrowRight,
  Building2,
  Circle,
  CircleCheck,
  ClipboardCheck,
  Clock3,
  ShieldCheck,
  Package,
  X,
  Info,
  MapPin,
  Search,
  ArrowRightLeft,
  CheckCircle2,
  Edit,
  Send,
  Truck,
  Loader2,
  Trash2,
  AlertTriangle,
} from "lucide-react";
import AdminActionButton from "../../components/admin/AdminActionButton";
import type {
  AdminRole,
  Product,
  Warehouse,
  InventoryItem,
  TransferOrder,
  WarehouseInventoryMovement,
  ProductPricingHistoryEntry,
} from "../../types/admin";
import { apiService } from "../../services/api";
import { useToast } from "../../context/ToastContext";
import WarehouseInventoryPanel from "../../components/admin/WarehouseInventoryPanel";
import {
  mockInventoryItems,
  mockProducts,
  mockTransferOrders,
  mockWarehouseMovements,
  mockWarehouses,
} from "../../data/mockAdminData";

type ModalType = "warehouse" | "inventory" | null;
type WarehousePanel =
  | "overview"
  | "operating-flow"
  | "inventory-management"
  | "activity";
type WarehouseFlowRole = "source" | "destination" | "node";

interface AdminWarehousesProps {
  activePanel?: WarehousePanel;
  selectedWarehouseId?: string | null;
  onSelectedWarehouseChange?: (warehouseId: string | null) => void;
  canEditOperatingFlow?: boolean;
  currentAdminRole?: AdminRole;
  assignedWarehouseIds?: string[];
}

interface WarehouseNavigationState {
  warehouseId?: string;
  editWarehouseId?: string;
  createWarehouse?: boolean;
}

interface AdminWarehouseFormData {
  name?: string;
  type?: string;
  warehouseRole?: string;
  location?: string;
  manager?: string;
  capacity?: string;
  productId?: string;
  productName?: string;
  sku?: string;
  warehouseId?: string;
  quantity?: string;
  reorderPoint?: string;
  maxStock?: string;
  unitPrice?: string;
  supplier?: string;
  category?: string;
}

const stripSeedPrefix = (value: string) => {
  return (value || "").replace(/^seed[-_\s]*/i, "").trim();
};

const normalizeDisplayText = (value: string) => {
  return stripSeedPrefix(value).replace(/_/g, " ").replace(/\s+/g, " ").trim();
};

const normalizeSkuText = (value: string) => {
  return stripSeedPrefix(value).trim();
};

const normalizeMatchKey = (value: string) => {
  return normalizeDisplayText(value)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
};

const formatCurrency = (value: number) => {
  return `₱${value.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

const formatTransferStatus = (status: string) => {
  return status
    .split("_")
    .map((segment) => segment.charAt(0).toUpperCase() + segment.slice(1))
    .join(" ");
};


const getWarehouseFlowPosition = (warehouse: Warehouse) => {
  const parsed = Number(warehouse.flowPosition);
  if (Number.isFinite(parsed)) {
    return parsed;
  }
  return Number.MAX_SAFE_INTEGER;
};

const sortWarehousesForFlow = (warehouseList: Warehouse[]) => {
  return [...warehouseList].sort((a, b) => {
    const flowPositionDiff = getWarehouseFlowPosition(a) - getWarehouseFlowPosition(b);
    if (flowPositionDiff !== 0) {
      return flowPositionDiff;
    }
    return a.name.localeCompare(b.name);
  });
};

const getNextFlowPosition = (warehouseList: Warehouse[]) => {
  const validPositions = warehouseList
    .map((warehouse) => Number(warehouse.flowPosition))
    .filter((value) => Number.isFinite(value));

  if (!validPositions.length) {
    return 1;
  }

  return Math.max(...validPositions) + 1;
};

const getDefaultWarehouseFlowStage = (role?: Warehouse["warehouseRole"] | string) => {
  if (role === "supply") {
    return "Intake Stage";
  }

  if (role === "fulfillment") {
    return "Fulfillment Stage";
  }

  return "Transfer Stage";
};

const getDefaultWarehouseDescription = (role?: Warehouse["warehouseRole"] | string) => {
  if (role === "supply") {
    return "Receives supplier stock and forwards products to fulfillment warehouses for processing and dispatch.";
  }
  return "Processes and dispatches customer orders, managing inventory for selling and shipping.";
};

const getWarehouseRoleLabel = (
  role?: Warehouse["warehouseRole"],
  detailed = false,
) => {
  if (role === "supply") {
    return detailed ? "Supply Hub (Supplier Storage)" : "Supply Hub";
  }

  return detailed ? "Fulfillment (Selling & Dispatch)" : "Fulfillment";
};

const resolveWarehouseFlowRole = (
  warehouse: Warehouse,
  index: number,
  totalWarehouses: number,
): WarehouseFlowRole => {
  if (
    warehouse.flowRole === "source" ||
    warehouse.flowRole === "destination" ||
    warehouse.flowRole === "node"
  ) {
    return warehouse.flowRole;
  }

  const isSource = index === 0;
  const isDestination = index === totalWarehouses - 1 && totalWarehouses > 1;
  if (isSource) {
    return "source";
  }
  if (isDestination) {
    return "destination";
  }
  return "node";
};

const getWarehouseFlowPurpose = (warehouse: Warehouse, role: WarehouseFlowRole) => {
  if (warehouse.description?.trim()) {
    return warehouse.description.trim();
  }

  if (warehouse.warehouseRole === "supply") {
    return "Initial receiving warehouse for incoming supplier stock before processing.";
  }

  if (warehouse.warehouseRole === "fulfillment") {
    return "Processing and fulfillment center where stock is prepared for customer orders.";
  }

  if (role === "source") {
    return "Primary source location for outgoing stock movements and transfer requests.";
  }

  if (role === "destination") {
    return "Final destination location where products are prepared for order fulfillment.";
  }

  return "Intermediate warehouse in the operating flow.";
};

const WAREHOUSE_FLOW_TONES = [
  {
    circle: "border-primary text-primary dark:border-primary dark:text-primary",
    stem: "bg-primary/80",
    frame: "border-primary/55 bg-primary/5 dark:border-primary/45 dark:bg-primary/10",
    inner: "border-primary/30 bg-background/90 dark:border-primary/35 dark:bg-background/40",
    icon: "text-primary",
    line: "bg-primary/75 text-primary",
  },
  {
    circle: "border-violet-500 text-violet-600 dark:border-violet-400 dark:text-violet-300",
    stem: "bg-violet-500/80 dark:bg-violet-400/80",
    frame: "border-violet-400/55 bg-violet-500/5 dark:border-violet-400/45 dark:bg-violet-500/10",
    inner: "border-violet-400/35 bg-background/90 dark:border-violet-400/35 dark:bg-background/40",
    icon: "text-violet-600 dark:text-violet-300",
    line: "bg-violet-500/75 text-violet-600 dark:bg-violet-400/75 dark:text-violet-300",
  },
  {
    circle: "border-indigo-500 text-indigo-600 dark:border-indigo-400 dark:text-indigo-300",
    stem: "bg-indigo-500/80 dark:bg-indigo-400/80",
    frame: "border-indigo-400/55 bg-indigo-500/5 dark:border-indigo-400/45 dark:bg-indigo-500/10",
    inner: "border-indigo-400/35 bg-background/90 dark:border-indigo-400/35 dark:bg-background/40",
    icon: "text-indigo-600 dark:text-indigo-300",
    line: "bg-indigo-500/75 text-indigo-600 dark:bg-indigo-400/75 dark:text-indigo-300",
  },
  {
    circle: "border-sky-500 text-sky-600 dark:border-sky-400 dark:text-sky-300",
    stem: "bg-sky-500/80 dark:bg-sky-400/80",
    frame: "border-sky-400/55 bg-sky-500/5 dark:border-sky-400/45 dark:bg-sky-500/10",
    inner: "border-sky-400/35 bg-background/90 dark:border-sky-400/35 dark:bg-background/40",
    icon: "text-sky-600 dark:text-sky-300",
    line: "bg-sky-500/75 text-sky-600 dark:bg-sky-400/75 dark:text-sky-300",
  },
] as const;

const getWarehouseFlowTone = (index: number) => {
  return WAREHOUSE_FLOW_TONES[index % WAREHOUSE_FLOW_TONES.length];
};

const getWarehouseFlowStageTitle = (warehouse: Warehouse, role: WarehouseFlowRole) => {
  if (warehouse.flowStage?.trim()) {
    return warehouse.flowStage.trim();
  }

  if (warehouse.warehouseRole === "supply") {
    return "Intake Stage";
  }

  if (warehouse.warehouseRole === "fulfillment") {
    return "Fulfillment Stage";
  }

  if (role === "source") {
    return "Source Stage";
  }

  if (role === "destination") {
    return "Destination Stage";
  }

  return "Transfer Stage";
};

const getWarehouseFlowIcon = (warehouse: Warehouse, role: WarehouseFlowRole) => {
  if (warehouse.warehouseRole === "supply") {
    return Truck;
  }

  if (warehouse.warehouseRole === "fulfillment") {
    return ClipboardCheck;
  }

  if (role === "source") {
    return Package;
  }

  if (role === "destination") {
    return ShieldCheck;
  }

  return Building2;
};

const formatWarehouseLocation = (location?: Warehouse["location"]) => {
  if (!location) {
    return "Location not set";
  }

  const parts = [location.city, location.state, location.country].filter(Boolean);
  if (parts.length) {
    return parts.join(", ");
  }

  return location.address || "Location not set";
};

const WAREHOUSE_FLOW_STORAGE_KEY = "adminWarehouseFlow";
const TRANSPARENT_DRAG_IMAGE_SRC =
  "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==";

const resolveWarehouseFlow = (
  warehouseList: Warehouse[],
  preferred?: { sourceWarehouseId?: string; destinationWarehouseId?: string },
) => {
  const orderedWarehouses = sortWarehousesForFlow(warehouseList);
  if (!orderedWarehouses.length) {
    return {
      sourceWarehouseId: "",
      destinationWarehouseId: "",
    };
  }

  if (orderedWarehouses.length === 1) {
    return {
      sourceWarehouseId: String(orderedWarehouses[0].id),
      destinationWarehouseId: "",
    };
  }

  const warehouseIds = new Set(orderedWarehouses.map((warehouse) => String(warehouse.id)));
  const firstWarehouseId = String(orderedWarehouses[0].id);
  const lastWarehouseId = String(orderedWarehouses[orderedWarehouses.length - 1].id);

  let sourceWarehouseId = preferred?.sourceWarehouseId || "";
  if (!warehouseIds.has(String(sourceWarehouseId))) {
    sourceWarehouseId = firstWarehouseId;
  }

  let destinationWarehouseId = preferred?.destinationWarehouseId || "";
  if (
    !warehouseIds.has(String(destinationWarehouseId)) ||
    String(destinationWarehouseId) === String(sourceWarehouseId)
  ) {
    destinationWarehouseId =
      String(sourceWarehouseId) === lastWarehouseId
        ? firstWarehouseId
        : lastWarehouseId;
  }

  return {
    sourceWarehouseId: String(sourceWarehouseId || ""),
    destinationWarehouseId: String(destinationWarehouseId || ""),
  };
};

const getFlowWarehouseSequence = (
  orderedWarehouses: Warehouse[],
  sourceWarehouseId: string,
  destinationWarehouseId: string,
) => {
  if (!orderedWarehouses.length) {
    return [] as Warehouse[];
  }

  const sourceWarehouse = orderedWarehouses.find(
    (warehouse) => String(warehouse.id) === String(sourceWarehouseId || ""),
  );
  const destinationWarehouse = orderedWarehouses.find(
    (warehouse) => String(warehouse.id) === String(destinationWarehouseId || ""),
  );

  if (!sourceWarehouse) {
    return [] as Warehouse[];
  }

  if (!destinationWarehouse || String(destinationWarehouse.id) === String(sourceWarehouse.id)) {
    return [sourceWarehouse];
  }

  const sourcePosition = getWarehouseFlowPosition(sourceWarehouse);
  const destinationPosition = getWarehouseFlowPosition(destinationWarehouse);
  const minPosition = Math.min(sourcePosition, destinationPosition);
  const maxPosition = Math.max(sourcePosition, destinationPosition);

  const rangedWarehouses = orderedWarehouses.filter((warehouse) => {
    const warehousePosition = getWarehouseFlowPosition(warehouse);
    return warehousePosition >= minPosition && warehousePosition <= maxPosition;
  });

  if (!rangedWarehouses.length) {
    return [sourceWarehouse];
  }

  if (sourcePosition <= destinationPosition) {
    return rangedWarehouses;
  }

  return [...rangedWarehouses].reverse();
};

const expandFlowToAllWarehouses = (
  warehouseList: Warehouse[],
  sourceWarehouseId: string,
  destinationWarehouseId: string,
) => {
  const orderedWarehouses = sortWarehousesForFlow(warehouseList);
  if (!orderedWarehouses.length) {
    return {
      sourceWarehouseId: "",
      destinationWarehouseId: "",
    };
  }

  const resolvedFlow = resolveWarehouseFlow(orderedWarehouses, {
    sourceWarehouseId,
    destinationWarehouseId,
  });

  if (orderedWarehouses.length === 1) {
    return resolvedFlow;
  }

  const sourceIndex = orderedWarehouses.findIndex(
    (warehouse) => String(warehouse.id) === String(resolvedFlow.sourceWarehouseId),
  );
  const destinationIndex = orderedWarehouses.findIndex(
    (warehouse) => String(warehouse.id) === String(resolvedFlow.destinationWarehouseId),
  );

  if (sourceIndex === -1 || destinationIndex === -1 || sourceIndex === destinationIndex) {
    return {
      sourceWarehouseId: String(orderedWarehouses[0].id),
      destinationWarehouseId: String(orderedWarehouses[orderedWarehouses.length - 1].id),
    };
  }

  const isReverseDirection = sourceIndex > destinationIndex;
  return {
    sourceWarehouseId: String(
      isReverseDirection
        ? orderedWarehouses[orderedWarehouses.length - 1].id
        : orderedWarehouses[0].id,
    ),
    destinationWarehouseId: String(
      isReverseDirection
        ? orderedWarehouses[0].id
        : orderedWarehouses[orderedWarehouses.length - 1].id,
    ),
  };
};

const getUtilizationWidthClass = (utilization: number) => {
  if (utilization >= 100) return "w-full";
  if (utilization >= 90) return "w-11/12";
  if (utilization >= 80) return "w-10/12";
  if (utilization >= 70) return "w-9/12";
  if (utilization >= 60) return "w-8/12";
  if (utilization >= 50) return "w-6/12";
  if (utilization >= 40) return "w-5/12";
  if (utilization >= 30) return "w-4/12";
  if (utilization >= 20) return "w-3/12";
  if (utilization >= 10) return "w-2/12";
  if (utilization > 0) return "w-1/12";
  return "w-0";
};

type CheckpointStatus = "completed" | "current" | "pending" | "blocked";

const getVisiblePageNumbers = (currentPage: number, totalPages: number, windowSize = 5) => {
  if (totalPages <= windowSize) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const half = Math.floor(windowSize / 2);
  let start = Math.max(1, currentPage - half);
  const end = Math.min(totalPages, start + windowSize - 1);

  if (end - start + 1 < windowSize) {
    start = Math.max(1, end - windowSize + 1);
  }

  return Array.from({ length: end - start + 1 }, (_, index) => start + index);
};

const getCheckpointTone = (status: CheckpointStatus) => {
  if (status === "completed") {
    return {
      card: "border-emerald-200 bg-emerald-50/80 dark:border-emerald-900/40 dark:bg-emerald-900/10",
      icon: <CircleCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />,
      badge: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
      label: "Done",
    };
  }

  if (status === "current") {
    return {
      card: "border-blue-200 bg-blue-50/80 dark:border-blue-900/40 dark:bg-blue-900/10",
      icon: <Clock3 className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />,
      badge: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300",
      label: "In Progress",
    };
  }

  if (status === "blocked") {
    return {
      card: "border-red-200 bg-red-50/80 dark:border-red-900/40 dark:bg-red-900/10",
      icon: <Circle className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />,
      badge: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300",
      label: "Blocked",
    };
  }

  return {
    card: "border-border bg-muted/20",
    icon: <Circle className="h-3.5 w-3.5 text-muted-foreground" />,
    badge: "bg-muted text-muted-foreground",
    label: "Pending",
  };
};

export default function AdminWarehouses({
  activePanel = "overview",
  selectedWarehouseId: selectedWarehouseIdProp,
  onSelectedWarehouseChange,
  canEditOperatingFlow = true,
  currentAdminRole,
  assignedWarehouseIds,
}: AdminWarehousesProps) {
  const useMockData = import.meta.env.VITE_USE_MOCK_DATA === "true";
  const navigate = useNavigate();
  const location = useLocation();
  const { addToast } = useToast();

  const navigationState =
    (location.state as WarehouseNavigationState | null) || null;

  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [retiringWarehouseId, setRetiringWarehouseId] = useState<string | null>(null);
  const [retireTargetWarehouse, setRetireTargetWarehouse] = useState<Warehouse | null>(null);
  const [retireReason, setRetireReason] = useState("");
  const [retireMode, setRetireMode] = useState<"delete" | "deactivate">("deactivate");
  const [retireConfirmationInput, setRetireConfirmationInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [activeModal, setActiveModal] = useState<ModalType>(null);
  const [formData, setFormData] = useState<AdminWarehouseFormData>({});
  const [editingWarehouseId, setEditingWarehouseId] = useState<string | null>(null);
  const [editingInventoryId, setEditingInventoryId] = useState<string | null>(null);
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string | null>(null);
  const [selectedInventoryId, setSelectedInventoryId] = useState<string | null>(null);
  const [movements, setMovements] = useState<WarehouseInventoryMovement[]>([]);
  const [isActionSubmitting, setIsActionSubmitting] = useState(false);
  const [movementType, setMovementType] = useState<"restock" | "adjustment">("restock");
  const [movementQuantity, setMovementQuantity] = useState("0");
  const [movementCost, setMovementCost] = useState("");
  const [actionNotes, setActionNotes] = useState("");
  const [warehouseSearch, setWarehouseSearch] = useState("");
  const [inventorySearch, setInventorySearch] = useState("");
  const [pricingHistory, setPricingHistory] = useState<ProductPricingHistoryEntry[]>([]);
  const [staffUsers, setStaffUsers] = useState<{ id: string; name: string }[]>([]);
  const [isPricingHistoryLoading, setIsPricingHistoryLoading] = useState(false);
  const [viewingInventoryId, setViewingInventoryId] = useState<string | null>(null);
  const [transferOrders, setTransferOrders] = useState<TransferOrder[]>([]);
  const [isTransferLoading, setIsTransferLoading] = useState(false);
  const [isTransferSubmitting, setIsTransferSubmitting] = useState(false);
  const [transferDestinationWarehouseId, setTransferDestinationWarehouseId] = useState("");
  const [transferQuantity, setTransferQuantity] = useState("0");
  const [transferReasonCode, setTransferReasonCode] = useState("rebalancing");
  const [transferNotes, setTransferNotes] = useState("");
  const [inventoryActionTab, setInventoryActionTab] = useState<"stock" | "transfer" | "edit">("stock");
  const [activityTab, setActivityTab] = useState<"product_movements" | "pricing_history" | "stock_logs">("product_movements");
  const [warehouseListPage, setWarehouseListPage] = useState(1);
  const [inventoryPage, setInventoryPage] = useState(1);
  const [activityPage, setActivityPage] = useState(1);
  const [flowSourceWarehouseId, setFlowSourceWarehouseId] = useState("");
  const [flowDestinationWarehouseId, setFlowDestinationWarehouseId] = useState("");
  const [isFlowInitialized, setIsFlowInitialized] = useState(false);
  const [workspacePanel, setWorkspacePanel] = useState<WarehousePanel>(activePanel);
  const [isFlowEditing, setIsFlowEditing] = useState(false);
  const [flowPreviewWarehouseId, setFlowPreviewWarehouseId] = useState<string | null>(null);
  const [flowDraftWarehouses, setFlowDraftWarehouses] = useState<Warehouse[]>([]);
  const [draggedFlowWarehouseId, setDraggedFlowWarehouseId] = useState<string | null>(null);
  const [flowDragTargetWarehouseId, setFlowDragTargetWarehouseId] = useState<string | null>(null);
  const [flowDragPointer, setFlowDragPointer] = useState<{ x: number; y: number } | null>(null);
  const [flowDragPointerOffset, setFlowDragPointerOffset] = useState({ x: 0, y: 0 });
  const [flowDragCardSize, setFlowDragCardSize] = useState<{ width: number; height: number } | null>(null);
  const [isFlowOrderSaving, setIsFlowOrderSaving] = useState(false);
  const [showFlowSaveWarning, setShowFlowSaveWarning] = useState(false);
  const previousWarehouseCountRef = useRef(0);
  const flowDragOverlayRef = useRef<HTMLDivElement | null>(null);

  // Role-based warehouse scoping (must be after useState declarations)
  const isScopedUser =
    currentAdminRole !== "super-admin" &&
    Array.isArray(assignedWarehouseIds) &&
    assignedWarehouseIds.length > 0;
  const scopedWarehouseIdSet = useMemo(
    () =>
      isScopedUser
        ? new Set(
            (assignedWarehouseIds || []).map((id) => String(id).trim()).filter(Boolean),
          )
        : null,
    [isScopedUser, assignedWarehouseIds],
  );
  const isManagerSingleWarehouse =
    currentAdminRole === "warehouse-staff" && (assignedWarehouseIds?.length || 0) === 1;

  const visibleWarehouses = useMemo(() => {
    if (!isScopedUser || !scopedWarehouseIdSet) return warehouses;
    return warehouses.filter((wh) => scopedWarehouseIdSet.has(String(wh.id)));
  }, [warehouses, isScopedUser, scopedWarehouseIdSet]);

  // Constrain selected warehouse context to visible set
  useEffect(() => {
    if (!isScopedUser || !scopedWarehouseIdSet || !selectedWarehouseId) return;
    if (!scopedWarehouseIdSet.has(String(selectedWarehouseId))) {
      const fallback = visibleWarehouses[0]?.id || null;
      setSelectedWarehouseId(fallback);
      onSelectedWarehouseChange?.(fallback);
    }
  }, [isScopedUser, scopedWarehouseIdSet, selectedWarehouseId, visibleWarehouses, onSelectedWarehouseChange]);

  const showFlowConfiguration = workspacePanel === "operating-flow";
  const showSummaryCards = workspacePanel === "overview";
  const showWarehouseList = workspacePanel === "overview";
  const showWorkspaceArea =
    workspacePanel === "inventory-management" || workspacePanel === "activity";
  const showInventoryTable = workspacePanel === "inventory-management";
  const showActivityCard = workspacePanel === "activity";

  const setWarehouseContext = (warehouseId: string | null) => {
    setSelectedWarehouseId(warehouseId);
    onSelectedWarehouseChange?.(warehouseId);
  };

  const closeModal = () => {
    setActiveModal(null);
    setFormData({});
    setEditingWarehouseId(null);
    setEditingInventoryId(null);
  };

  const loadWarehouseData = async () => {
    setIsLoading(true);
    setError(null);
    try {
      if (useMockData) {
        const orderedWarehouses = sortWarehousesForFlow(mockWarehouses);
        setWarehouses(orderedWarehouses);
        setInventoryItems(mockInventoryItems);
        setProducts(mockProducts);
        const currentWarehouseContext =
          selectedWarehouseIdProp ?? selectedWarehouseId;
        if (orderedWarehouses.length > 0 && !currentWarehouseContext) {
          setWarehouseContext(orderedWarehouses[0].id);
        }
        return;
      }

      const [warehouseData, inventoryData, productData, usersData] = await Promise.all([
        apiService.admin.warehouses.getAll(),
        apiService.admin.inventory.getAll(),
        apiService.admin.getAllProducts(),
        apiService.admin.users.getAll(),
      ]);
      const staffRoles: string[] = ["admin", "warehouse-manager", "warehouse-staff", "super-admin"];
      setStaffUsers(
        usersData
          .filter((u) => staffRoles.includes(u.role))
          .map((u) => ({
            id: u.id,
            name: u.name || u.email,
          })),
      );
      const orderedWarehouses = sortWarehousesForFlow(warehouseData);
      setWarehouses(orderedWarehouses);
      setInventoryItems(inventoryData);
      setProducts(productData);
      const currentWarehouseContext = selectedWarehouseIdProp ?? selectedWarehouseId;
      if (orderedWarehouses.length > 0 && !currentWarehouseContext) {
        setWarehouseContext(orderedWarehouses[0].id);
      }
    } catch (loadError) {
      console.error("Failed to load warehouse data:", loadError);
      setError("Failed to load warehouse data. Please refresh and try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleWarehouseRetire = async (warehouse: Warehouse) => {
    const hasInventory = inventoryItems.some(
      (item) => String(item.warehouseId) === String(warehouse.id),
    );
    setRetireTargetWarehouse(warehouse);
    setRetireReason("");
    setRetireConfirmationInput("");
    setRetireMode(hasInventory ? "deactivate" : "deactivate");
  };

  const closeRetireWarehouseModal = () => {
    if (retiringWarehouseId) {
      return;
    }
    setRetireTargetWarehouse(null);
    setRetireReason("");
    setRetireConfirmationInput("");
    setRetireMode("deactivate");
  };

  const handleRetireWarehouseSubmit = async () => {
    if (!retireTargetWarehouse) {
      return;
    }

    const reason = retireReason.trim();
    if (!reason) {
      addToast("A reason is required for this action.", "error");
      return;
    }

    const warehouse = retireTargetWarehouse;
    const hasInventory = inventoryItems.some(
      (item) => String(item.warehouseId) === String(warehouse.id),
    );
    const mode: "delete" | "deactivate" = hasInventory ? "deactivate" : retireMode;
    const expectedConfirmation =
      mode === "delete"
        ? `DELETE ${warehouse.name}`
        : warehouse.name;

    if (retireConfirmationInput.trim() !== expectedConfirmation) {
      addToast("Confirmation text does not match.", "error");
      return;
    }

    try {
      setRetiringWarehouseId(warehouse.id);
      const response = await apiService.admin.warehouses.retire(warehouse.id, {
        mode,
        reason,
      });

      if (response.status === "deleted") {
        const nextWarehouses = sortWarehousesForFlow(
          warehouses.filter((item) => item.id !== warehouse.id),
        );
        setWarehouses(nextWarehouses);
        setInventoryItems((prev) =>
          prev.filter((item) => String(item.warehouseId) !== String(warehouse.id)),
        );

        const nextFlow = expandFlowToAllWarehouses(
          nextWarehouses,
          flowSourceWarehouseId,
          flowDestinationWarehouseId,
        );
        setFlowSourceWarehouseId(nextFlow.sourceWarehouseId);
        setFlowDestinationWarehouseId(nextFlow.destinationWarehouseId);

        if (selectedWarehouseId === warehouse.id) {
          setWarehouseContext(nextWarehouses[0]?.id ?? null);
        }
      } else if (response.status === "deactivated" && response.warehouse) {
        const nextWarehouses = sortWarehousesForFlow(
          warehouses.map((item) =>
            item.id === response.warehouse?.id ? response.warehouse : item,
          ),
        );
        setWarehouses(nextWarehouses);
      }

      addToast(response.message || "Warehouse updated.", "success");
      setRetireTargetWarehouse(null);
      setRetireReason("");
      setRetireConfirmationInput("");
      setRetireMode("deactivate");
    } catch (retireError: unknown) {
      console.error("Failed to retire warehouse:", retireError);
      const message =
        (retireError as { response?: { data?: { error?: string } } })?.response?.data
          ?.error || "Failed to update warehouse. Please try again.";
      addToast(message, "error");
    } finally {
      setRetiringWarehouseId(null);
    }
  };

  useEffect(() => {
    loadWarehouseData();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional mount-only fetch
  }, []);

  useEffect(() => {
    if (selectedWarehouseIdProp === undefined) {
      return;
    }

    if (selectedWarehouseIdProp !== selectedWarehouseId) {
      setSelectedWarehouseId(selectedWarehouseIdProp);
    }
  }, [selectedWarehouseIdProp, selectedWarehouseId]);

  useEffect(() => {
    setWorkspacePanel(activePanel);
  }, [activePanel]);

  const loadWarehouseMovements = async (warehouseId: string) => {
    try {
      if (useMockData) {
        setMovements(
          mockWarehouseMovements.filter(
            (movement) => String(movement.warehouse) === String(warehouseId),
          ),
        );
        return;
      }

      const data = await apiService.admin.inventory.getMovements({
        warehouse: warehouseId,
      });
      setMovements(data);
    } catch (movementError) {
      console.error("Failed to load warehouse movements:", movementError);
      setMovements([]);
    }
  };

  const loadTransferOrders = async () => {
    setIsTransferLoading(true);
    try {
      if (useMockData) {
        setTransferOrders(mockTransferOrders);
        return;
      }

      const data = await apiService.admin.productMovements.getAll();
      setTransferOrders(data);
    } catch (transferLoadError) {
      console.error("Failed to load product movements:", transferLoadError);
      setTransferOrders([]);
    } finally {
      setIsTransferLoading(false);
    }
  };

  useEffect(() => {
    if (!selectedWarehouseId) {
      setMovements([]);
      return;
    }

    loadWarehouseMovements(selectedWarehouseId);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- loadWarehouseMovements is stable, only re-run on warehouse change
  }, [selectedWarehouseId]);

  useEffect(() => {
    loadTransferOrders();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional mount-only fetch
  }, []);

  useEffect(() => {
    if (!warehouses.length || isFlowInitialized) {
      return;
    }

    let preferredFlow: { sourceWarehouseId?: string; destinationWarehouseId?: string } | undefined;
    try {
      const raw = window.localStorage.getItem(WAREHOUSE_FLOW_STORAGE_KEY);
      if (raw) {
        preferredFlow = JSON.parse(raw);
      }
    } catch (flowReadError) {
      console.error("Failed to read warehouse flow configuration:", flowReadError);
    }

    const resolvedFlow = resolveWarehouseFlow(warehouses, preferredFlow);
    const expandedFlow = expandFlowToAllWarehouses(
      warehouses,
      resolvedFlow.sourceWarehouseId,
      resolvedFlow.destinationWarehouseId,
    );
    setFlowSourceWarehouseId(expandedFlow.sourceWarehouseId);
    setFlowDestinationWarehouseId(expandedFlow.destinationWarehouseId);
    previousWarehouseCountRef.current = warehouses.length;
    setIsFlowInitialized(true);
  }, [isFlowInitialized, warehouses]);

  useEffect(() => {
    if (!isFlowInitialized) {
      return;
    }

    const resolvedFlow = resolveWarehouseFlow(warehouses, {
      sourceWarehouseId: flowSourceWarehouseId,
      destinationWarehouseId: flowDestinationWarehouseId,
    });

    if (
      resolvedFlow.sourceWarehouseId !== flowSourceWarehouseId ||
      resolvedFlow.destinationWarehouseId !== flowDestinationWarehouseId
    ) {
      setFlowSourceWarehouseId(resolvedFlow.sourceWarehouseId);
      setFlowDestinationWarehouseId(resolvedFlow.destinationWarehouseId);
      return;
    }

    try {
      window.localStorage.setItem(
        WAREHOUSE_FLOW_STORAGE_KEY,
        JSON.stringify(resolvedFlow),
      );
    } catch (flowWriteError) {
      console.error("Failed to store warehouse flow configuration:", flowWriteError);
    }
  }, [
    isFlowInitialized,
    warehouses,
    flowSourceWarehouseId,
    flowDestinationWarehouseId,
  ]);

  const handleWarehouseView = (warehouse: Warehouse) => {
    if (workspacePanel === "overview") {
      navigate("/admin/warehouses-inventory", {
        state: { warehouseId: warehouse.id } as WarehouseNavigationState,
      });
      return;
    }

    setWarehouseContext(warehouse.id);
    const firstInventory = inventoryItems.find(
      (item) => item.warehouseId === warehouse.id,
    );
    setSelectedInventoryId(firstInventory?.id ?? null);
    setWorkspacePanel("inventory-management");
  };

  const handleWarehouseEditAction = (warehouse: Warehouse) => {
    if (workspacePanel === "overview") {
      navigate("/admin/warehouses-operating-flow", {
        state: { editWarehouseId: warehouse.id } as WarehouseNavigationState,
      });
      return;
    }

    handleWarehouseEdit(warehouse);
  };

  const handleWarehouseEdit = (warehouse: Warehouse) => {
    setEditingWarehouseId(warehouse.id);
    setEditingInventoryId(null);
    setFormData({
      name: warehouse.name,
      warehouseRole: warehouse.warehouseRole || "fulfillment",
      location:
        warehouse.location.address ||
        [warehouse.location.city, warehouse.location.state, warehouse.location.country]
          .filter(Boolean)
          .join(", "),
      manager: warehouse.manager,
      capacity: String(warehouse.capacity || ""),
    });
    setActiveModal("warehouse");
  };

  useEffect(() => {
    const routeWarehouseId = navigationState?.warehouseId;
    if (workspacePanel !== "inventory-management" || !routeWarehouseId) {
      return;
    }

    const targetWarehouse = warehouses.find(
      (warehouse) => String(warehouse.id) === String(routeWarehouseId),
    );
    if (!targetWarehouse) {
      return;
    }

    setWarehouseContext(targetWarehouse.id);
    const firstInventory = inventoryItems.find(
      (item) => String(item.warehouseId) === String(targetWarehouse.id),
    );
    setSelectedInventoryId(firstInventory?.id ?? null);
    navigate(location.pathname, { replace: true, state: null });
  // eslint-disable-next-line react-hooks/exhaustive-deps -- setWarehouseContext is a local non-memoized helper
  }, [
    workspacePanel,
    navigationState?.warehouseId,
    warehouses,
    inventoryItems,
    location.pathname,
    navigate,
  ]);

  useEffect(() => {
    const routeEditWarehouseId = navigationState?.editWarehouseId;
    if (workspacePanel !== "operating-flow" || !routeEditWarehouseId) {
      return;
    }

    const targetWarehouse = warehouses.find(
      (warehouse) => String(warehouse.id) === String(routeEditWarehouseId),
    );
    if (!targetWarehouse) {
      return;
    }

    handleWarehouseEdit(targetWarehouse);
    navigate(location.pathname, { replace: true, state: null });
  }, [
    workspacePanel,
    navigationState?.editWarehouseId,
    warehouses,
    location.pathname,
    navigate,
  ]);

  useEffect(() => {
    const shouldCreateWarehouse = Boolean(navigationState?.createWarehouse);
    if (workspacePanel !== "operating-flow" || !shouldCreateWarehouse || isLoading) {
      return;
    }

    setEditingWarehouseId(null);
    setEditingInventoryId(null);
    setFormData({
      warehouseRole: "fulfillment",
    });
    setActiveModal("warehouse");
    navigate(location.pathname, { replace: true, state: null });
  }, [
    workspacePanel,
    navigationState?.createWarehouse,
    isLoading,
    warehouses,
    location.pathname,
    navigate,
  ]);

  const handleInventoryView = (item: InventoryItem) => {
    setWarehouseContext(item.warehouseId);
    setSelectedInventoryId(item.id);
  };

  const handleNavigateToAddProduct = () => {
    navigate("/admin/add-product", {
      state: {
        source: "warehouses-inventory",
        warehouseId: selectedWarehouseId || undefined,
      },
    });
  };

  const handleAddInventoryItem = () => {
    setEditingInventoryId(null);
    setEditingWarehouseId(null);
    setFormData({
      warehouseId: selectedWarehouseId || "",
      productId: "",
      productName: "",
      sku: "",
      quantity: "",
      unitPrice: "",
      reorderPoint: "",
      maxStock: "",
      supplier: "",
      category: "",
    });
    setActiveModal("inventory");
  };

  const handleInventoryDetailsView = (item: InventoryItem) => {
    setWarehouseContext(item.warehouseId);
    setSelectedInventoryId(item.id);
    setViewingInventoryId(item.id);
  };

  const handleInventoryDelete = async (id: string) => {
    if (
      window.confirm("Are you sure you want to delete this inventory item?")
    ) {
      try {
        await apiService.admin.inventory.delete(id);
        setInventoryItems((prev) => prev.filter((item) => item.id !== id));
        addToast("Inventory item deleted.", "success");
      } catch (deleteError) {
        console.error("Failed to delete inventory item:", deleteError);
        addToast(
          "Failed to delete inventory item. Please try again.",
          "error",
        );
      }
    }
  };

  const parseLocation = (value: string | undefined) => {
    const normalized = (value || "").trim();
    if (!normalized) {
      return { address: "", city: "", state: "", zip_code: "", country: "United States" };
    }

    const parts = normalized
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);

    const city = parts[0] || normalized;
    const state = parts[1] || "N/A";
    const country = parts[2] || "United States";

    return {
      address: normalized,
      city,
      state,
      zip_code: "",
      country,
    };
  };

  const handleWarehouseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const location = parseLocation(formData.location);
      const fallbackFlowPosition = editingWarehouseId
        ? Number(
            warehouses.find((warehouse) => warehouse.id === editingWarehouseId)
              ?.flowPosition ?? getNextFlowPosition(warehouses),
          )
        : getNextFlowPosition(warehouses);
      const flowPosition = Math.max(0, fallbackFlowPosition);
      const warehouseRole: "supply" | "fulfillment" =
        formData.warehouseRole === "supply" ? "supply" : "fulfillment";
      const payload = {
        name: (formData.name || "").trim(),
        warehouse_role: warehouseRole,
        description: getDefaultWarehouseDescription(warehouseRole),
        flow_stage: getDefaultWarehouseFlowStage(warehouseRole),
        address: location.address,
        city: location.city,
        state: location.state,
        zip_code: location.zip_code,
        country: location.country,
        manager: (formData.manager || "").trim(),
        capacity: parseInt(formData.capacity || "0", 10),
        flow_position: flowPosition,
      };

      if (editingWarehouseId) {
        const updated = await apiService.admin.warehouses.update(
          editingWarehouseId,
          payload,
        );
        const nextWarehouses = sortWarehousesForFlow(
          warehouses.map((warehouse) =>
            warehouse.id === updated.id ? updated : warehouse,
          ),
        );
        setWarehouses(nextWarehouses);
        const nextFlow = expandFlowToAllWarehouses(
          nextWarehouses,
          flowSourceWarehouseId,
          flowDestinationWarehouseId,
        );
        setFlowSourceWarehouseId(nextFlow.sourceWarehouseId);
        setFlowDestinationWarehouseId(nextFlow.destinationWarehouseId);
      } else {
        const created = await apiService.admin.warehouses.create({
          ...payload,
          status: "active",
        });
        const nextWarehouses = sortWarehousesForFlow([...warehouses, created]);
        setWarehouses(nextWarehouses);
        const nextFlow = expandFlowToAllWarehouses(
          nextWarehouses,
          flowSourceWarehouseId,
          flowDestinationWarehouseId,
        );
        setFlowSourceWarehouseId(nextFlow.sourceWarehouseId);
        setFlowDestinationWarehouseId(nextFlow.destinationWarehouseId);
      }

      closeModal();
    } catch (createError: unknown) {
      console.error("Failed to create warehouse:", createError);
      const maybeErrors = (createError as { response?: { data?: Record<string, unknown> } })?.response?.data;
      window.alert(
        (typeof maybeErrors?.error === "string" ? maybeErrors.error : "") ||
          "Failed to create warehouse. Please check the form and try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleInventorySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const rawProductId = (formData.productId || "").trim();
      const numericProductId = Number.parseInt(rawProductId, 10);
      const linkedProductId =
        Number.isFinite(numericProductId) && numericProductId > 0
          ? numericProductId
          : null;
      const payload: Parameters<typeof apiService.admin.inventory.create>[0] = {
        warehouse: formData.warehouseId || "",
        product: linkedProductId,
        external_product_id: linkedProductId ? "" : rawProductId,
        product_name: (formData.productName || "").trim(),
        sku: (formData.sku || "").trim() || `SKU-${Date.now()}`,
        quantity: parseInt(formData.quantity || "0", 10),
        reserved_quantity: 0,
        reorder_point: parseInt(formData.reorderPoint || "0", 10) || 10,
        max_stock: parseInt(formData.maxStock || "0", 10) || 100,
        unit_cost: parseFloat(formData.unitPrice || "0"),
        supplier: (formData.supplier || "").trim(),
        category: (formData.category || "").trim(),
      };

      if (editingInventoryId) {
        const updated = await apiService.admin.inventory.update(
          editingInventoryId,
          payload,
        );
        setInventoryItems((prev) =>
          prev.map((item) => (item.id === updated.id ? updated : item)),
        );
        addToast("Inventory item updated.", "success");
      } else {
        const created = await apiService.admin.inventory.create(payload);
        setInventoryItems((prev) => [...prev, created]);
        addToast("Inventory item added.", "success");
      }

      closeModal();
    } catch (createError: unknown) {
      console.error("Failed to save inventory item:", createError);
      const data = (createError as { response?: { data?: Record<string, unknown> } })?.response?.data;
      const msg =
        (typeof data === "string" ? data : "") ||
        (typeof data?.error === "string" ? data.error : "") ||
        (typeof data?.detail === "string" ? data.detail : "") ||
        (data && typeof data === "object"
          ? Object.entries(data)
              .map(([k, v]) =>
                Array.isArray(v) ? `${k}: ${v.join(", ")}` : `${k}: ${v}`,
              )
              .join("; ")
          : "") ||
        "Failed to save inventory item. Please check the form and try again.";
      addToast(msg, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const selectedWarehouse = useMemo(
    () => warehouses.find((warehouse) => warehouse.id === selectedWarehouseId) || null,
    [selectedWarehouseId, warehouses],
  );

  const selectedWarehouseInventory = useMemo(() => {
    if (!selectedWarehouseId) {
      return [] as InventoryItem[];
    }

    return inventoryItems
      .filter((item) => item.warehouseId === selectedWarehouseId)
      .sort((a, b) => b.quantity - a.quantity);
  }, [inventoryItems, selectedWarehouseId]);

  const selectedInventory = useMemo(
    () =>
      selectedWarehouseInventory.find((item) => item.id === selectedInventoryId) ||
      selectedWarehouseInventory[0] ||
      null,
    [selectedInventoryId, selectedWarehouseInventory],
  );

  useEffect(() => {
    if (!selectedWarehouseInventory.length) {
      setSelectedInventoryId(null);
      return;
    }

    if (
      !selectedInventoryId ||
      !selectedWarehouseInventory.some((item) => item.id === selectedInventoryId)
    ) {
      setSelectedInventoryId(selectedWarehouseInventory[0].id);
    }
  }, [selectedWarehouseInventory, selectedInventoryId]);

  useEffect(() => {
    if (!selectedWarehouseInventory.length) {
      return;
    }
  }, [selectedWarehouseInventory]);

  const productsById = useMemo(() => {
    const map = new Map<string, Product>();
    products.forEach((product) => {
      map.set(String(product.id), product);
    });
    return map;
  }, [products]);

  const productsByName = useMemo(() => {
    const map = new Map<string, Product>();
    products.forEach((product) => {
      const key = normalizeMatchKey(product.name);
      if (key && !map.has(key)) {
        map.set(key, product);
      }
    });
    return map;
  }, [products]);

  const resolveLinkedProduct = (item: InventoryItem) => {
    const byId = productsById.get(String(item.productId));
    if (byId) {
      return byId;
    }

    const inventorySkuKey = normalizeMatchKey(item.sku);
    if (inventorySkuKey) {
      const bySku = products.find(
        (product) => normalizeMatchKey(product.sku || "") === inventorySkuKey,
      );
      if (bySku) {
        return bySku;
      }
    }

    return productsByName.get(normalizeMatchKey(item.productName)) || null;
  };

  const warehouseCards = useMemo(() => {
    return visibleWarehouses
      .filter((warehouse) => {
        if (!warehouseSearch.trim()) {
          return true;
        }

        const needle = warehouseSearch.toLowerCase();
        const haystack = [
          warehouse.name,
          warehouse.location.city,
          warehouse.location.address,
          warehouse.warehouseRole || "",
        ]
          .join(" ")
          .toLowerCase();

        return haystack.includes(needle);
      })
      .map((warehouse) => {
        const items = inventoryItems.filter((item) => item.warehouseId === warehouse.id);
        const units = items.reduce((sum, item) => sum + item.quantity, 0);
        const value = items.reduce((sum, item) => sum + item.totalValue, 0);
        const lowStockCount = items.filter(
          (item) => item.quantity <= (item.reorderPoint || 0),
        ).length;

        return {
          warehouse,
          items,
          units,
          value,
          lowStockCount,
        };
      });
  }, [inventoryItems, warehouseSearch, visibleWarehouses]);

  const warehouseCardPageSize = 6;
  const totalWarehousePages = Math.max(
    1,
    Math.ceil(warehouseCards.length / warehouseCardPageSize),
  );
  const normalizedWarehouseListPage = Math.min(warehouseListPage, totalWarehousePages);
  const paginatedWarehouseCards = useMemo(() => {
    const start = (normalizedWarehouseListPage - 1) * warehouseCardPageSize;
    return warehouseCards.slice(start, start + warehouseCardPageSize);
  }, [warehouseCards, normalizedWarehouseListPage]);
  const warehousePageStart =
    warehouseCards.length === 0
      ? 0
      : (normalizedWarehouseListPage - 1) * warehouseCardPageSize + 1;
  const warehousePageEnd =
    warehouseCards.length === 0
      ? 0
      : Math.min(
          normalizedWarehouseListPage * warehouseCardPageSize,
          warehouseCards.length,
        );

  const selectedWarehouseEconomics = useMemo(() => {
    return selectedWarehouseInventory.map((item) => {
      const linkedProduct = resolveLinkedProduct(item);
      const sellingPrice = linkedProduct ? linkedProduct.price : null;
      const unitMargin = sellingPrice === null ? null : sellingPrice - item.unitCost;
      const marginPct =
        sellingPrice && sellingPrice > 0 && unitMargin !== null
          ? (unitMargin / sellingPrice) * 100
          : null;

      return {
        item,
        linkedProduct,
        sellingPrice,
        unitMargin,
        marginPct,
      };
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps -- resolveLinkedProduct's actual data deps (productsById, productsByName, products) are listed
  }, [selectedWarehouseInventory, productsById, productsByName, products]);

  const filteredSelectedWarehouseEconomics = useMemo(() => {
    if (!inventorySearch.trim()) {
      return selectedWarehouseEconomics;
    }

    const needle = inventorySearch.toLowerCase();
    return selectedWarehouseEconomics.filter(({ item }) => {
      const haystack = [item.productName, item.sku, item.category, item.supplier]
        .join(" ")
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [inventorySearch, selectedWarehouseEconomics]);

  const inventoryPageSize = 12;
  const totalInventoryPages = Math.max(
    1,
    Math.ceil(filteredSelectedWarehouseEconomics.length / inventoryPageSize),
  );
  const normalizedInventoryPage = Math.min(inventoryPage, totalInventoryPages);
  const paginatedSelectedWarehouseEconomics = useMemo(() => {
    const start = (normalizedInventoryPage - 1) * inventoryPageSize;
    return filteredSelectedWarehouseEconomics.slice(start, start + inventoryPageSize);
  }, [filteredSelectedWarehouseEconomics, normalizedInventoryPage]);
  const inventoryPageStart =
    filteredSelectedWarehouseEconomics.length === 0
      ? 0
      : (normalizedInventoryPage - 1) * inventoryPageSize + 1;
  const inventoryPageEnd =
    filteredSelectedWarehouseEconomics.length === 0
      ? 0
      : Math.min(
          normalizedInventoryPage * inventoryPageSize,
          filteredSelectedWarehouseEconomics.length,
        );

  const selectedInventoryWithEconomics = useMemo(() => {
    if (!selectedInventory) {
      return null;
    }

    return (
      selectedWarehouseEconomics.find(({ item }) => item.id === selectedInventory.id) ||
      null
    );
  }, [selectedInventory, selectedWarehouseEconomics]);

  const supplyHubWarehouse = useMemo(
    () => warehouses.find((warehouse) => warehouse.warehouseRole === "supply") || null,
    [warehouses],
  );

  const flowOrderedWarehouses = useMemo(
    () => sortWarehousesForFlow(warehouses),
    [warehouses],
  );

  const flowWarehouseSequence = useMemo(() => {
    return flowOrderedWarehouses;
  }, [flowOrderedWarehouses]);

  const flowRenderedWarehouses = useMemo(
    () => (isFlowEditing ? flowDraftWarehouses : flowWarehouseSequence),
    [isFlowEditing, flowDraftWarehouses, flowWarehouseSequence],
  );

  const flowOrderChangeCount = useMemo(() => {
    if (!isFlowEditing || !flowDraftWarehouses.length) {
      return 0;
    }

    return flowDraftWarehouses.reduce((changedCount, warehouse, index) => {
      const nextFlowPosition = index + 1;
      return changedCount + (getWarehouseFlowPosition(warehouse) !== nextFlowPosition ? 1 : 0);
    }, 0);
  }, [isFlowEditing, flowDraftWarehouses]);

  const hasFlowOrderChanges = flowOrderChangeCount > 0;

  const isDraftSupplyHubMisplaced = useMemo(() => {
    if (!isFlowEditing || !flowDraftWarehouses.length || !supplyHubWarehouse) return false;
    return flowDraftWarehouses[0]?.warehouseRole !== "supply";
  }, [isFlowEditing, flowDraftWarehouses, supplyHubWarehouse]);

  const draggedFlowWarehousePreview = useMemo(() => {
    if (!draggedFlowWarehouseId) {
      return null;
    }

    const draggedIndex = flowRenderedWarehouses.findIndex(
      (warehouse) => String(warehouse.id) === String(draggedFlowWarehouseId),
    );
    if (draggedIndex === -1) {
      return null;
    }

    const warehouse = flowRenderedWarehouses[draggedIndex];
    const role = resolveWarehouseFlowRole(
      warehouse,
      draggedIndex,
      flowRenderedWarehouses.length,
    );
    const roleTone = getWarehouseFlowTone(draggedIndex);
    const FlowIcon = getWarehouseFlowIcon(warehouse, role);
    const stageTitle = getWarehouseFlowStageTitle(warehouse, role);

    return {
      warehouse,
      roleTone,
      FlowIcon,
      stageTitle,
      orderLabel: String(draggedIndex + 1).padStart(2, "0"),
      roleLabel: getWarehouseRoleLabel(warehouse.warehouseRole),
    };
  }, [draggedFlowWarehouseId, flowRenderedWarehouses]);

  useEffect(() => {
    if (!flowOrderedWarehouses.length) {
      setFlowSourceWarehouseId("");
      setFlowDestinationWarehouseId("");
      return;
    }

    const firstWarehouseId = String(flowOrderedWarehouses[0].id);
    const lastWarehouseId = String(flowOrderedWarehouses[flowOrderedWarehouses.length - 1].id);

    if (flowSourceWarehouseId !== firstWarehouseId) {
      setFlowSourceWarehouseId(firstWarehouseId);
    }

    const nextDestinationId = flowOrderedWarehouses.length > 1 ? lastWarehouseId : "";
    if (flowDestinationWarehouseId !== nextDestinationId) {
      setFlowDestinationWarehouseId(nextDestinationId);
    }
  }, [flowOrderedWarehouses, flowSourceWarehouseId, flowDestinationWarehouseId]);

  useEffect(() => {
    if (!isFlowEditing) {
      setFlowDraftWarehouses([]);
      setDraggedFlowWarehouseId(null);
      setFlowDragTargetWarehouseId(null);
      setFlowDragPointer(null);
      setFlowDragPointerOffset({ x: 0, y: 0 });
      setFlowDragCardSize(null);
      setShowFlowSaveWarning(false);
      return;
    }

    setFlowDraftWarehouses(flowOrderedWarehouses);
  }, [isFlowEditing, flowOrderedWarehouses]);

  useEffect(() => {
    if (!draggedFlowWarehouseId) {
      return;
    }

    const handleWindowDragOver = (event: DragEvent) => {
      if (event.clientX > 0 || event.clientY > 0) {
        setFlowDragPointer({ x: event.clientX, y: event.clientY });
      }
    };

    window.addEventListener("dragover", handleWindowDragOver);
    return () => {
      window.removeEventListener("dragover", handleWindowDragOver);
    };
  }, [draggedFlowWarehouseId]);

  useEffect(() => {
    const overlayElement = flowDragOverlayRef.current;
    if (!overlayElement) {
      return;
    }

    if (!flowDragPointer || !flowDragCardSize) {
      overlayElement.style.left = "0px";
      overlayElement.style.top = "0px";
      overlayElement.style.width = "0px";
      overlayElement.style.height = "0px";
      return;
    }

    overlayElement.style.left = `${flowDragPointer.x - flowDragPointerOffset.x}px`;
    overlayElement.style.top = `${flowDragPointer.y - flowDragPointerOffset.y}px`;
    overlayElement.style.width = `${flowDragCardSize.width}px`;
    overlayElement.style.height = `${flowDragCardSize.height}px`;
  }, [flowDragPointer, flowDragPointerOffset, flowDragCardSize]);

  useEffect(() => {
    const currentWarehouseCount = warehouses.length;
    const previousWarehouseCount = previousWarehouseCountRef.current;

    if (!isFlowInitialized) {
      previousWarehouseCountRef.current = currentWarehouseCount;
      return;
    }

    if (currentWarehouseCount > previousWarehouseCount && flowOrderedWarehouses.length > 1) {
      const currentSequence = getFlowWarehouseSequence(
        flowOrderedWarehouses,
        flowSourceWarehouseId,
        flowDestinationWarehouseId,
      );

      if (currentSequence.length < flowOrderedWarehouses.length) {
        const sourceIndex = flowOrderedWarehouses.findIndex(
          (warehouse) => String(warehouse.id) === String(flowSourceWarehouseId),
        );
        const destinationIndex = flowOrderedWarehouses.findIndex(
          (warehouse) => String(warehouse.id) === String(flowDestinationWarehouseId),
        );

        if (sourceIndex !== -1 && destinationIndex !== -1 && sourceIndex !== destinationIndex) {
          const isReverseDirection = sourceIndex > destinationIndex;
          const expandedSourceWarehouseId = String(
            isReverseDirection
              ? flowOrderedWarehouses[flowOrderedWarehouses.length - 1].id
              : flowOrderedWarehouses[0].id,
          );
          const expandedDestinationWarehouseId = String(
            isReverseDirection
              ? flowOrderedWarehouses[0].id
              : flowOrderedWarehouses[flowOrderedWarehouses.length - 1].id,
          );

          setFlowSourceWarehouseId(expandedSourceWarehouseId);
          setFlowDestinationWarehouseId(expandedDestinationWarehouseId);
        }
      }
    }

    previousWarehouseCountRef.current = currentWarehouseCount;
  }, [
    warehouses.length,
    isFlowInitialized,
    flowOrderedWarehouses,
    flowSourceWarehouseId,
    flowDestinationWarehouseId,
  ]);

  const flowPreviewWarehouse = useMemo(
    () =>
      flowRenderedWarehouses.find(
        (warehouse) => String(warehouse.id) === String(flowPreviewWarehouseId),
      ) || null,
    [flowRenderedWarehouses, flowPreviewWarehouseId],
  );

  const flowPreviewRole = useMemo<WarehouseFlowRole | null>(() => {
    if (!flowPreviewWarehouse) {
      return null;
    }

    const previewIndex = flowRenderedWarehouses.findIndex(
      (warehouse) => String(warehouse.id) === String(flowPreviewWarehouse.id),
    );

    if (previewIndex === -1) {
      if (
        flowPreviewWarehouse.flowRole === "source" ||
        flowPreviewWarehouse.flowRole === "destination" ||
        flowPreviewWarehouse.flowRole === "node"
      ) {
        return flowPreviewWarehouse.flowRole;
      }
      return null;
    }

    return resolveWarehouseFlowRole(
      flowPreviewWarehouse,
      previewIndex,
      flowRenderedWarehouses.length,
    );
  }, [flowPreviewWarehouse, flowRenderedWarehouses]);

  const handleFlowDragStart = (
    event: React.DragEvent<HTMLDivElement>,
    warehouseId: string,
  ) => {
    if (!isFlowEditing || !canEditOperatingFlow) {
      return;
    }

    const cardBounds = event.currentTarget.getBoundingClientRect();
    const hasPointerCoordinates =
      event.clientX !== 0 ||
      event.clientY !== 0 ||
      event.screenX !== 0 ||
      event.screenY !== 0;
    const pointerOffsetX = cardBounds.width;
    const pointerOffsetY = cardBounds.height;
    const pointerX = hasPointerCoordinates
      ? event.clientX
      : cardBounds.left + cardBounds.width / 2;
    const pointerY = hasPointerCoordinates
      ? event.clientY
      : cardBounds.top + cardBounds.height / 2;

    const transparentImage = new Image();
    transparentImage.src = TRANSPARENT_DRAG_IMAGE_SRC;
    event.dataTransfer.setDragImage(transparentImage, 0, 0);
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", warehouseId);

    setDraggedFlowWarehouseId(warehouseId);
    setFlowDragTargetWarehouseId(warehouseId);
    setFlowDragPointer({ x: pointerX, y: pointerY });
    setFlowDragPointerOffset({
      x: pointerOffsetX,
      y: pointerOffsetY,
    });
    setFlowDragCardSize({
      width: cardBounds.width,
      height: cardBounds.height,
    });
  };

  const handleFlowDragEnd = () => {
    setDraggedFlowWarehouseId(null);
    setFlowDragTargetWarehouseId(null);
    setFlowDragPointer(null);
    setFlowDragPointerOffset({ x: 0, y: 0 });
    setFlowDragCardSize(null);
  };

  const handleFlowDrop = (targetWarehouseId: string) => {
    if (!isFlowEditing || !draggedFlowWarehouseId || draggedFlowWarehouseId === targetWarehouseId) {
      return;
    }

    setFlowDraftWarehouses((prev) => {
      const fromIndex = prev.findIndex(
        (warehouse) => String(warehouse.id) === String(draggedFlowWarehouseId),
      );
      const toIndex = prev.findIndex(
        (warehouse) => String(warehouse.id) === String(targetWarehouseId),
      );

      if (fromIndex === -1 || toIndex === -1) {
        return prev;
      }

      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });

    setDraggedFlowWarehouseId(null);
    setFlowDragTargetWarehouseId(null);
    setFlowDragPointer(null);
    setFlowDragPointerOffset({ x: 0, y: 0 });
    setFlowDragCardSize(null);
  };

  const doFlowOrderSave = async () => {
    setShowFlowSaveWarning(false);
    setIsFlowOrderSaving(true);
    try {
      const changedWarehouses = flowDraftWarehouses
        .map((warehouse, index) => ({
          warehouse,
          nextFlowPosition: index + 1,
        }))
        .filter(
          ({ warehouse, nextFlowPosition }) =>
            getWarehouseFlowPosition(warehouse) !== nextFlowPosition,
        );

      if (changedWarehouses.length) {
        await Promise.all(
          changedWarehouses.map(({ warehouse, nextFlowPosition }) =>
            apiService.admin.warehouses.update(warehouse.id, {
              name: warehouse.name,
              description: getDefaultWarehouseDescription(warehouse.warehouseRole),
              flow_stage: getDefaultWarehouseFlowStage(warehouse.warehouseRole),
              address: warehouse.location.address,
              city: warehouse.location.city,
              state: warehouse.location.state,
              zip_code: warehouse.location.zipCode,
              country: warehouse.location.country,
              manager: warehouse.manager,
              capacity: warehouse.capacity,
              flow_position: nextFlowPosition,
            }),
          ),
        );
      }

      await loadWarehouseData();
      setIsFlowEditing(false);
    } catch (flowSaveError) {
      console.error("Failed to save warehouse flow order:", flowSaveError);
      window.alert("Failed to save warehouse flow order. Please try again.");
    } finally {
      setIsFlowOrderSaving(false);
    }
  };

  const handleFlowOrderSave = () => {
    if (!flowDraftWarehouses.length) {
      setIsFlowEditing(false);
      return;
    }
    if (isDraftSupplyHubMisplaced) {
      setShowFlowSaveWarning(true);
      return;
    }
    doFlowOrderSave();
  };

  useEffect(() => {
    if (!flowPreviewWarehouseId) {
      return;
    }

    const stillExists = flowWarehouseSequence.some(
      (warehouse) => String(warehouse.id) === String(flowPreviewWarehouseId),
    );

    if (!stillExists) {
      setFlowPreviewWarehouseId(null);
    }
  }, [flowPreviewWarehouseId, flowWarehouseSequence]);

  const isSelectedWarehouseSupplyHub = useMemo(
    () => Boolean(selectedWarehouse && selectedWarehouse.warehouseRole === "supply"),
    [selectedWarehouse],
  );

  const transferDestinationOptions = useMemo(() => {
    if (!selectedWarehouse || !isSelectedWarehouseSupplyHub) {
      return [] as Warehouse[];
    }

    return warehouses.filter(
      (warehouse) =>
        warehouse.warehouseRole === "fulfillment" &&
        String(warehouse.id) !== String(selectedWarehouse.id),
    );
  }, [
    selectedWarehouse,
    isSelectedWarehouseSupplyHub,
    warehouses,
  ]);

  useEffect(() => {
    if (!isSelectedWarehouseSupplyHub) {
      setTransferDestinationWarehouseId("");
    }
  }, [isSelectedWarehouseSupplyHub, selectedWarehouseId]);

  useEffect(() => {
    setWarehouseListPage(1);
  }, [warehouseSearch]);

  useEffect(() => {
    setInventoryPage(1);
  }, [inventorySearch, selectedWarehouseId]);

  useEffect(() => {
    if (workspacePanel === "inventory-management") {
      setInventoryActionTab("stock");
    }
  }, [workspacePanel, selectedInventory?.id]);

  useEffect(() => {
    setActivityPage(1);
  }, [activityTab, selectedWarehouseId]);

  useEffect(() => {
    if (workspacePanel === "inventory-management") {
      setActivityTab("product_movements");
      return;
    }

    if (workspacePanel === "activity") {
      setActivityTab("stock_logs");
    }
  }, [workspacePanel]);

  useEffect(() => {
    if (
      (workspacePanel === "inventory-management" || workspacePanel === "activity") &&
      warehouses.length > 0
    ) {
      if (!selectedWarehouseId) {
        setWarehouseContext(warehouses[0].id);
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- setWarehouseContext is a local non-memoized helper
  }, [workspacePanel, warehouses, selectedWarehouseId]);

  const selectedWarehouseTransferOrders = useMemo(() => {
    if (!selectedWarehouseId) {
      return [] as TransferOrder[];
    }

    return transferOrders
      .filter(
        (order) =>
          String(order.source_warehouse) === String(selectedWarehouseId) ||
          String(order.destination_warehouse) === String(selectedWarehouseId),
      )
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      );
  }, [selectedWarehouseId, transferOrders]);

  const activityPageSize = 8;
  const totalActivityPages = useMemo(() => {
    const totalItems =
      activityTab === "product_movements"
        ? selectedWarehouseTransferOrders.length
        : activityTab === "pricing_history"
          ? pricingHistory.length
          : movements.length;

    return Math.max(1, Math.ceil(totalItems / activityPageSize));
  }, [activityTab, selectedWarehouseTransferOrders.length, pricingHistory.length, movements.length]);
  const normalizedActivityPage = Math.min(activityPage, totalActivityPages);

  const paginatedMovementRequests = useMemo(() => {
    const start = (normalizedActivityPage - 1) * activityPageSize;
    return selectedWarehouseTransferOrders.slice(start, start + activityPageSize);
  }, [selectedWarehouseTransferOrders, normalizedActivityPage]);

  const paginatedPricingHistory = useMemo(() => {
    const start = (normalizedActivityPage - 1) * activityPageSize;
    return pricingHistory.slice(start, start + activityPageSize);
  }, [pricingHistory, normalizedActivityPage]);

  const paginatedStockLogs = useMemo(() => {
    const start = (normalizedActivityPage - 1) * activityPageSize;
    return movements.slice(start, start + activityPageSize);
  }, [movements, normalizedActivityPage]);
  const totalCurrentActivityItems =
    activityTab === "product_movements"
      ? selectedWarehouseTransferOrders.length
      : activityTab === "pricing_history"
        ? pricingHistory.length
        : movements.length;
  const activityPageStart =
    totalCurrentActivityItems === 0
      ? 0
      : (normalizedActivityPage - 1) * activityPageSize + 1;
  const activityPageEnd =
    totalCurrentActivityItems === 0
      ? 0
      : Math.min(normalizedActivityPage * activityPageSize, totalCurrentActivityItems);

  const viewingInventoryWithEconomics = useMemo(() => {
    if (!viewingInventoryId) {
      return null;
    }

    return (
      selectedWarehouseEconomics.find(({ item }) => item.id === viewingInventoryId) ||
      null
    );
  }, [selectedWarehouseEconomics, viewingInventoryId]);

  const renderPaginationFooter = (
    currentPage: number,
    totalPages: number,
    onPageChange: (page: number) => void,
  ) => {
    const visiblePages = getVisiblePageNumbers(currentPage, totalPages);

    return (
      <div className="flex items-center gap-1">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => onPageChange(Math.max(1, currentPage - 1))}
          disabled={currentPage <= 1}
        >
          Prev
        </Button>
        {visiblePages[0] > 1 && (
          <>
            <Button type="button" size="sm" variant="outline" onClick={() => onPageChange(1)}>
              1
            </Button>
            {visiblePages[0] > 2 && (
              <span className="px-1 text-xs text-muted-foreground">...</span>
            )}
          </>
        )}
        {visiblePages.map((page) => (
          <Button
            key={page}
            type="button"
            size="sm"
            variant={page === currentPage ? "default" : "outline"}
            onClick={() => onPageChange(page)}
          >
            {page}
          </Button>
        ))}
        {visiblePages[visiblePages.length - 1] < totalPages && (
          <>
            {visiblePages[visiblePages.length - 1] < totalPages - 1 && (
              <span className="px-1 text-xs text-muted-foreground">...</span>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onPageChange(totalPages)}
            >
              {totalPages}
            </Button>
          </>
        )}
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
          disabled={currentPage >= totalPages}
        >
          Next
        </Button>
      </div>
    );
  };

  const getTransferCheckpoints = (order: TransferOrder) => {
    const terminalStatus = order.status === "rejected" || order.status === "cancelled";
    const approvalDone =
      Boolean(order.approved_at) ||
      ["approved", "in_transit", "partially_received", "completed"].includes(order.status);
    const shippedDone =
      Boolean(order.shipped_at) ||
      ["in_transit", "partially_received", "completed"].includes(order.status);
    const receivedDone = Boolean(order.received_at) || order.status === "completed";

    const approvalStatus: CheckpointStatus = terminalStatus
      ? "blocked"
      : approvalDone
        ? "completed"
        : order.status === "pending_approval"
          ? "current"
          : "pending";
    const shippedStatus: CheckpointStatus = terminalStatus
      ? "blocked"
      : shippedDone
        ? "completed"
        : order.status === "approved"
          ? "current"
          : "pending";
    const receivingStatus: CheckpointStatus = terminalStatus
      ? "blocked"
      : receivedDone
        ? "completed"
        : order.status === "partially_received"
          ? "current"
          : "pending";

    return [
      {
        key: "requested",
        title: "Requested",
        description: "Source team creates and submits transfer",
        actor: order.requested_by_name || "Unassigned",
        at: order.submitted_at || order.created_at,
        status: order.status === "draft" ? "current" : ("completed" as CheckpointStatus),
        icon: <ClipboardCheck className="h-4 w-4 text-primary" />,
      },
      {
        key: "approved",
        title: "Superior Approval",
        description: "Supervisor verifies quantities and route",
        actor: order.approved_by_name || "Pending superior",
        at: order.approved_at,
        status: approvalStatus,
        icon: <ShieldCheck className="h-4 w-4 text-primary" />,
      },
      {
        key: "transported",
        title: "Transport Dispatch",
        description: "Transport personnel moves products to destination",
        actor: order.shipped_by_name || "Pending transporter",
        at: order.shipped_at,
        status: shippedStatus,
        icon: <Truck className="h-4 w-4 text-primary" />,
      },
      {
        key: "received",
        title: "Receiving Checkpoint",
        description: "Destination confirms received quantities",
        actor: order.received_by_name || "Pending receiver",
        at: order.received_at,
        status: receivingStatus,
        icon: <CheckCircle2 className="h-4 w-4 text-primary" />,
      },
    ];
  };

  useEffect(() => {
    const linkedProductId = selectedInventoryWithEconomics?.linkedProduct?.id;
    if (!linkedProductId) {
      setPricingHistory([]);
      return;
    }

    let mounted = true;
    const loadPricingHistory = async () => {
      setIsPricingHistoryLoading(true);
      try {
        const history = await apiService.admin.getProductPricingHistory(linkedProductId);
        if (mounted) {
          setPricingHistory(history);
        }
      } catch (historyError) {
        console.error("Failed to load pricing history:", historyError);
        if (mounted) {
          setPricingHistory([]);
        }
      } finally {
        if (mounted) {
          setIsPricingHistoryLoading(false);
        }
      }
    };

    loadPricingHistory();
    return () => {
      mounted = false;
    };
  }, [selectedInventoryWithEconomics?.linkedProduct?.id]);

  const handleSaveItemEdit = async (
    itemId: string,
    patch: {
      sku: string;
      reorder_point: number;
      max_stock: number;
      unit_cost: number;
      supplier: string;
      category: string;
    },
  ) => {
    try {
      const updated = await apiService.admin.inventory.update(itemId, patch);
      setInventoryItems((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
      addToast("Inventory item updated.", "success");
    } catch (editError: unknown) {
      console.error("Failed to update inventory item:", editError);
      const msg = (editError as { response?: { data?: { error?: string } } })?.response?.data?.error;
      window.alert(msg || "Failed to update inventory item.");
    }
  };

  const handleSaveMovement = async () => {
    if (!selectedInventory || !selectedWarehouse) {
      return;
    }

    if (movementType === "restock" && !isSelectedWarehouseSupplyHub) {
      window.alert(
        `Receipts can only be posted to the Supply Hub warehouse (${supplyHubWarehouse?.name || "Mightee Mart"}).`,
      );
      return;
    }

    setIsActionSubmitting(true);
    try {

      const quantity = parseInt(movementQuantity || "0", 10);

      if (movementType === "restock") {
        const unitCost = movementCost.trim() === "" ? undefined : parseFloat(movementCost);
        if (quantity <= 0) {
          window.alert("Purchase quantity must be greater than zero.");
          return;
        }

        await apiService.admin.inventory.receive(selectedInventory.id, {
          quantity,
          unit_cost: unitCost,
          notes: actionNotes.trim(),
        });
      } else {
        if (quantity < 0) {
          window.alert("Adjusted quantity cannot be negative.");
          return;
        }

        await apiService.admin.inventory.adjust(selectedInventory.id, {
          quantity,
          notes: actionNotes.trim(),
        });
      }

      await loadWarehouseData();
      if (selectedWarehouseId) {
        await loadWarehouseMovements(selectedWarehouseId);
      }
      setMovementQuantity("0");
      setMovementCost("");
      setActionNotes("");
    } catch (actionError: unknown) {
      console.error("Failed to save movement:", actionError);
      window.alert((actionError as { response?: { data?: { error?: string } } })?.response?.data?.error || "Failed to save movement.");
    } finally {
      setIsActionSubmitting(false);
    }
  };

  const refreshWorkspaceData = async () => {
    await loadWarehouseData();
    if (selectedWarehouseId) {
      await loadWarehouseMovements(selectedWarehouseId);
    }
    await loadTransferOrders();
  };

  const handleCreateTransferOrder = async (submitAfterCreate: boolean) => {
    if (!selectedInventory || !selectedWarehouse) {
      return;
    }

    if (!isSelectedWarehouseSupplyHub) {
      window.alert(
        `Transfers can only be created from the Supply Hub warehouse (${supplyHubWarehouse?.name || "Mightee Mart"}).`,
      );
      return;
    }

    const quantity = parseInt(transferQuantity || "0", 10);
    if (!transferDestinationWarehouseId) {
      window.alert("Select a destination warehouse.");
      return;
    }

    if (transferDestinationWarehouseId === selectedWarehouse.id) {
      window.alert("Source and destination warehouse must be different.");
      return;
    }

    if (quantity <= 0) {
      window.alert("Transfer quantity must be greater than zero.");
      return;
    }

    if (quantity > selectedInventory.availableQuantity) {
      window.alert(
        `Transfer quantity exceeds available stock (${selectedInventory.availableQuantity}).`,
      );
      return;
    }

    setIsTransferSubmitting(true);
    try {
      const created = await apiService.admin.productMovements.create({
        source_warehouse: selectedWarehouse.id,
        destination_warehouse: transferDestinationWarehouseId,
        reason_code: transferReasonCode.trim(),
        notes: transferNotes.trim(),
        lines: [
          {
            source_inventory_item: selectedInventory.id,
            requested_quantity: quantity,
            notes: transferNotes.trim(),
          },
        ],
      });

      if (submitAfterCreate) {
        await apiService.admin.productMovements.submit(created.id, transferNotes.trim());
      }

      await refreshWorkspaceData();
      setTransferDestinationWarehouseId("");
      setTransferQuantity("0");
      setTransferReasonCode("rebalancing");
      setTransferNotes("");
    } catch (transferError: unknown) {
      console.error("Failed to create product movement:", transferError);
      window.alert(
        (transferError as { response?: { data?: { error?: string } } })?.response?.data?.error ||
          "Failed to create product movement.",
      );
    } finally {
      setIsTransferSubmitting(false);
    }
  };

  const handleTransferAction = async (
    transferOrder: TransferOrder,
    action:
      | "submit"
      | "approve"
      | "reject"
      | "ship"
      | "receive_all"
      | "complete"
      | "cancel",
  ) => {
    setIsTransferSubmitting(true);
    try {
      if (action === "submit") {
        await apiService.admin.productMovements.submit(transferOrder.id);
      } else if (action === "approve") {
        await apiService.admin.productMovements.approve(transferOrder.id);
      } else if (action === "reject") {
        await apiService.admin.productMovements.reject(transferOrder.id, "Rejected from admin warehouse panel.");
      } else if (action === "ship") {
        await apiService.admin.productMovements.ship(transferOrder.id);
      } else if (action === "receive_all") {
        const receivableLines = transferOrder.lines
          .filter((line) => line.outstanding_to_receive > 0)
          .map((line) => ({
            line_id: line.id,
            received_quantity: line.outstanding_to_receive,
          }));

        if (receivableLines.length === 0) {
          window.alert("No outstanding shipped quantity to receive.");
          return;
        }

        await apiService.admin.productMovements.receive(transferOrder.id, {
          notes: "Receive all remaining shipped quantity.",
          lines: receivableLines,
        });
      } else if (action === "complete") {
        await apiService.admin.productMovements.complete(transferOrder.id);
      } else if (action === "cancel") {
        await apiService.admin.productMovements.cancel(transferOrder.id, "Cancelled from admin warehouse panel.");
      }

      await refreshWorkspaceData();
    } catch (transferActionError: unknown) {
      console.error("Failed to run product movement action:", transferActionError);
      window.alert(
        (transferActionError as { response?: { data?: { error?: string } } })?.response?.data?.error ||
          "Failed to run product movement action.",
      );
    } finally {
      setIsTransferSubmitting(false);
    }
  };

  const renderModal = () => {
    if (!activeModal) return null;
    const isWarehouseModal = activeModal === "warehouse";
    const isEditMode = isWarehouseModal
      ? Boolean(editingWarehouseId)
      : Boolean(editingInventoryId);

    return (
      <div
        className="fixed inset-0 !m-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            closeModal();
          }
        }}
      >
        <div
          className="bg-card rounded-2xl border border-border shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between p-6 border-b border-border">
            <div className="flex items-center gap-3">
              <div className="size-10 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
                {isWarehouseModal ? (
                  <Building2 className="w-5 h-5" />
                ) : (
                  <Package className="w-5 h-5" />
                )}
              </div>
              <h2 className="text-xl font-semibold text-foreground">
                {isWarehouseModal
                  ? isEditMode
                    ? "Edit Warehouse"
                    : "Add New Warehouse"
                  : isEditMode
                    ? "Edit Inventory Item"
                    : "Add Inventory Item"}
              </h2>
            </div>
            <button
              onClick={closeModal}
              title="Close modal"
              aria-label="Close modal"
              className="size-8 rounded-lg hover:bg-muted transition-colors flex items-center justify-center text-muted-foreground hover:text-foreground"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-6 overflow-y-auto max-h-[calc(90vh-140px)]">
            {isWarehouseModal ? (
              <form onSubmit={handleWarehouseSubmit} className="space-y-4">
                <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4 mb-4">
                  <div className="flex items-start gap-3">
                    <Info className="w-5 h-5 text-blue-600 dark:text-blue-400 mt-0.5 flex-shrink-0" />
                    <div className="text-sm text-blue-900 dark:text-blue-100">
                      <p className="font-semibold mb-2">Warehouse Types:</p>
                      <ul className="space-y-1">
                        <li>
                          <strong>Mighty Mart:</strong> Storage facility where
                          products are received and placed by suppliers before
                          processing.
                        </li>
                        <li>
                          <strong>KST:</strong> Processing center where products
                          are unboxed, inspected, and prepared for selling to
                          customers.
                        </li>
                      </ul>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-foreground mb-2">
                    Warehouse Name *
                  </label>
                  <input
                    type="text"
                    required
                    className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                    placeholder="e.g., Mighty Mart - North"
                    value={formData.name || ""}
                    onChange={(e) =>
                      setFormData({ ...formData, name: e.target.value })
                    }
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-foreground mb-2">
                    Warehouse Role *
                  </label>
                  <select
                    required
                    aria-label="Warehouse role"
                    className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                    value={formData.warehouseRole || "fulfillment"}
                    onChange={(e) =>
                      setFormData({ ...formData, warehouseRole: e.target.value })
                    }
                  >
                    <option value="fulfillment">Fulfillment — selling &amp; dispatch point</option>
                    <option value="supply">Supply Hub — receives supplier stock &amp; sends to fulfillment</option>
                  </select>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Only one Supply Hub should exist at a time. All others should be Fulfillment.
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-foreground mb-2">
                    Warehouse Location *
                  </label>
                  <input
                    type="text"
                    required
                    className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                    placeholder="e.g., Seoul, South Korea"
                    value={formData.location || ""}
                    onChange={(e) =>
                      setFormData({ ...formData, location: e.target.value })
                    }
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-foreground mb-2">
                    Manager *
                  </label>
                  <select
                    required
                    className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                    value={formData.manager || ""}
                    onChange={(e) =>
                      setFormData({ ...formData, manager: e.target.value })
                    }
                  >
                    <option value="" disabled>Select a staff member</option>
                    {staffUsers.map((s) => (
                      <option key={s.id} value={s.name}>{s.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-foreground mb-2">
                    Capacity (units) *
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                    placeholder="e.g., 10000"
                    value={formData.capacity || ""}
                    onChange={(e) =>
                      setFormData({ ...formData, capacity: e.target.value })
                    }
                  />
                </div>

                <div className="flex gap-3 pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    className="flex-1"
                    onClick={closeModal}
                    disabled={isSubmitting}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" className="flex-1" disabled={isSubmitting}>
                    {isSubmitting
                      ? "Saving..."
                      : isEditMode
                        ? "Save Warehouse"
                        : "Add Warehouse"}
                  </Button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleInventorySubmit} className="space-y-4">
                <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg p-4 mb-4">
                  <div className="flex items-start gap-3">
                    <Info className="w-5 h-5 text-amber-600 dark:text-amber-400 mt-0.5 flex-shrink-0" />
                    <div className="text-sm text-amber-900 dark:text-amber-100">
                      <p>
                        Add inventory to track products across your warehouse
                        locations. Inventory in <strong>Mighty Mart</strong>{" "}
                        represents supplier stock, while <strong>KST</strong>{" "}
                        inventory is ready for customer orders.
                      </p>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-foreground mb-2">
                    Catalog Product *
                  </label>
                  <select
                    required
                    aria-label="Catalog product"
                    className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                    value={formData.productId || ""}
                    onChange={(e) => {
                      const pickedId = e.target.value;
                      const picked = products.find((p) => p.id === pickedId);
                      setFormData((prev) => ({
                        ...prev,
                        productId: pickedId,
                        productName: picked?.name ?? prev.productName ?? "",
                        category: picked?.category ?? prev.category ?? "",
                        unitPrice:
                          prev.unitPrice && prev.unitPrice !== ""
                            ? prev.unitPrice
                            : picked?.price
                              ? String(picked.price)
                              : prev.unitPrice ?? "",
                      }));
                    }}
                  >
                    <option value="">Select a catalog product…</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {normalizeDisplayText(p.name)}
                        {p.category ? ` • ${normalizeDisplayText(p.category)}` : ""}
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-muted-foreground mt-1">
                    Don’t see the product?{" "}
                    <button
                      type="button"
                      onClick={handleNavigateToAddProduct}
                      className="text-primary hover:underline"
                    >
                      Add it to the catalog first
                    </button>
                    .
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-foreground mb-2">
                    SKU *
                  </label>
                  <input
                    type="text"
                    required
                    className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                    placeholder="e.g., CB-WH1-001"
                    value={formData.sku || ""}
                    onChange={(e) =>
                      setFormData({ ...formData, sku: e.target.value })
                    }
                  />
                  <p className="text-xs text-muted-foreground mt-1">
                    Unique stock keeping unit within this warehouse.
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-foreground mb-2">
                    Warehouse *
                  </label>
                  <select
                    required
                    disabled={isManagerSingleWarehouse}
                    aria-label="Inventory warehouse"
                    className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
                    value={formData.warehouseId || ""}
                    onChange={(e) =>
                      setFormData({ ...formData, warehouseId: e.target.value })
                    }
                  >
                    <option value="">Select warehouse</option>
                    {visibleWarehouses.map((warehouse) => (
                      <option key={warehouse.id} value={warehouse.id}>
                        {warehouse.name} - {warehouse.location.address},{" "}
                        {warehouse.location.city}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-2">
                      Quantity *
                    </label>
                    <input
                      type="number"
                      required
                      min="0"
                      className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                      placeholder="e.g., 100"
                      value={formData.quantity || ""}
                      onChange={(e) =>
                        setFormData({ ...formData, quantity: e.target.value })
                      }
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-foreground mb-2">
                      Unit Price *
                    </label>
                    <input
                      type="number"
                      required
                      min="0"
                      step="0.01"
                      className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                      placeholder="e.g., 25.00"
                      value={formData.unitPrice || ""}
                      onChange={(e) =>
                        setFormData({ ...formData, unitPrice: e.target.value })
                      }
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-foreground mb-2">
                    Reorder Point
                  </label>
                  <input
                    type="number"
                    min="0"
                    className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                    placeholder="e.g., 10 (default)"
                    value={formData.reorderPoint || ""}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        reorderPoint: e.target.value,
                      })
                    }
                  />
                  <p className="text-xs text-muted-foreground mt-1">
                    Alert when stock falls below this level
                  </p>
                </div>

                <div className="flex gap-3 pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    className="flex-1"
                    onClick={closeModal}
                    disabled={isSubmitting}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" className="flex-1" disabled={isSubmitting}>
                    {isSubmitting
                      ? "Saving..."
                      : isEditMode
                        ? "Save Inventory Item"
                        : "Add Inventory Item"}
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderFlowWarehouseModal = () => {
    if (!flowPreviewWarehouse || !flowPreviewRole) {
      return null;
    }

    const warehouseRoleLabel = getWarehouseRoleLabel(
      flowPreviewWarehouse.warehouseRole,
      true,
    );

    return (
      <div
        className="fixed inset-0 !m-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
        onClick={() => setFlowPreviewWarehouseId(null)}
      >
        <div
          className="bg-card rounded-2xl border border-border shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between p-6 border-b border-border">
            <div className="flex items-center gap-3">
              <div className="size-10 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
                <Building2 className="w-5 h-5" />
              </div>
              <h2 className="text-xl font-semibold text-foreground">View Warehouse</h2>
            </div>
            <button
              onClick={() => setFlowPreviewWarehouseId(null)}
              title="Close modal"
              aria-label="Close modal"
              className="size-8 rounded-lg hover:bg-muted transition-colors flex items-center justify-center text-muted-foreground hover:text-foreground"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-6 overflow-y-auto max-h-[calc(90vh-140px)] space-y-4">
            <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4 mb-4">
              <div className="flex items-start gap-3">
                <Info className="w-5 h-5 text-blue-600 dark:text-blue-400 mt-0.5 flex-shrink-0" />
                <div className="text-sm text-blue-900 dark:text-blue-100">
                  <p className="font-semibold mb-2">Flow Details:</p>
                  <ul className="space-y-1">
                    <li>
                      <strong>Stage:</strong> {getWarehouseFlowStageTitle(flowPreviewWarehouse, flowPreviewRole)}
                    </li>
                    <li>
                      <strong>Role:</strong> {warehouseRoleLabel}
                    </li>
                  </ul>
                </div>
              </div>
            </div>

            <div>
              <div>
                <label className="block text-sm font-medium text-foreground mb-2">
                  Warehouse Name
                </label>
                <input
                  type="text"
                  readOnly
                  value={flowPreviewWarehouse.name}
                  className="w-full px-4 py-2 border border-input rounded-lg bg-background text-foreground"
                />
              </div>
            </div>

            <div>
              <div>
                <label className="block text-sm font-medium text-foreground mb-2">
                  Type
                </label>
                <input
                  type="text"
                  readOnly
                  value={warehouseRoleLabel}
                  className="w-full px-4 py-2 border border-input rounded-lg bg-background text-foreground"
                />
              </div>
            </div>

            <div>
              <div>
                <label className="block text-sm font-medium text-foreground mb-2">
                  Description
                </label>
                <textarea
                  readOnly
                  rows={4}
                  value={getWarehouseFlowPurpose(flowPreviewWarehouse, flowPreviewRole)}
                  className="w-full px-4 py-2 border border-input rounded-lg bg-background text-foreground"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Location
              </label>
              <input
                type="text"
                readOnly
                value={formatWarehouseLocation(flowPreviewWarehouse.location)}
                className="w-full px-4 py-2 border border-input rounded-lg bg-background text-foreground"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Flow Position
              </label>
              <input
                type="text"
                readOnly
                value={
                  getWarehouseFlowPosition(flowPreviewWarehouse) === Number.MAX_SAFE_INTEGER
                    ? "Not set"
                    : String(getWarehouseFlowPosition(flowPreviewWarehouse))
                }
                className="w-full px-4 py-2 border border-input rounded-lg bg-background text-foreground"
              />
            </div>

            <div className="flex gap-3 pt-4">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => setFlowPreviewWarehouseId(null)}
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderRetireWarehouseModal = () => {
    if (!retireTargetWarehouse) {
      return null;
    }

    const hasInventory = inventoryItems.some(
      (item) => String(item.warehouseId) === String(retireTargetWarehouse.id),
    );
    const effectiveMode: "delete" | "deactivate" = hasInventory ? "deactivate" : retireMode;
    const expectedConfirmation =
      effectiveMode === "delete"
        ? `DELETE ${retireTargetWarehouse.name}`
        : retireTargetWarehouse.name;
    const isConfirmationValid =
      retireConfirmationInput.trim() === expectedConfirmation;
    const canSubmit =
      Boolean(retireReason.trim()) &&
      isConfirmationValid &&
      !retiringWarehouseId;
    const actionLabel = hasInventory
      ? "Deactivate Warehouse"
      : retireMode === "delete"
        ? "Delete Warehouse"
        : "Deactivate Warehouse";

    return (
      <div
        className="fixed inset-0 !m-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            closeRetireWarehouseModal();
          }
        }}
      >
        <div
          className="bg-card rounded-2xl border border-border shadow-2xl w-full max-w-xl overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between p-6 border-b border-border">
            <div className="flex items-center gap-3">
              <div className="size-10 rounded-lg bg-red-500/10 flex items-center justify-center text-red-600">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl font-semibold text-foreground">Retire Warehouse</h2>
                <p className="text-sm text-muted-foreground mt-0.5">{retireTargetWarehouse.name}</p>
              </div>
            </div>
            <button
              onClick={closeRetireWarehouseModal}
              title="Close modal"
              aria-label="Close modal"
              className="size-8 rounded-lg hover:bg-muted transition-colors flex items-center justify-center text-muted-foreground hover:text-foreground"
              disabled={Boolean(retiringWarehouseId)}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-6 space-y-4">
            <div className="text-sm text-muted-foreground">
              Provide a reason before deleting or deactivating this warehouse.
            </div>

            {hasInventory && (
              <div className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-900/20 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
                This warehouse has inventory records. It cannot be deleted and will be set to inactive.
              </div>
            )}

            <div className="space-y-2">
              <p className="text-sm font-medium text-foreground">Action</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setRetireMode("delete")}
                  disabled={hasInventory || Boolean(retiringWarehouseId)}
                  className={`rounded-lg border px-3 py-2 text-sm text-left transition-colors ${
                    retireMode === "delete"
                      ? "border-red-300 bg-red-50 text-red-700 dark:bg-red-900/20 dark:border-red-800 dark:text-red-300"
                      : "border-input bg-background text-foreground"
                  } disabled:opacity-50 disabled:cursor-not-allowed`}
                >
                  Delete permanently
                </button>
                <button
                  type="button"
                  onClick={() => setRetireMode("deactivate")}
                  disabled={Boolean(retiringWarehouseId)}
                  className={`rounded-lg border px-3 py-2 text-sm text-left transition-colors ${
                    retireMode === "deactivate"
                      ? "border-primary/40 bg-primary/10 text-primary"
                      : "border-input bg-background text-foreground"
                  }`}
                >
                  Mark as inactive
                </button>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-2">Reason *</label>
              <textarea
                value={retireReason}
                onChange={(e) => setRetireReason(e.target.value)}
                rows={4}
                placeholder="Explain why this warehouse is being deleted or deactivated..."
                className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                disabled={Boolean(retiringWarehouseId)}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Confirmation *
              </label>
              <p className="mb-2 text-xs text-muted-foreground">
                Type <span className="font-semibold text-foreground">{expectedConfirmation}</span> to continue.
              </p>
              <input
                type="text"
                value={retireConfirmationInput}
                onChange={(e) => setRetireConfirmationInput(e.target.value)}
                placeholder={expectedConfirmation}
                className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                disabled={Boolean(retiringWarehouseId)}
              />
              {!isConfirmationValid && retireConfirmationInput.trim() && (
                <p className="mt-1 text-xs text-red-600">Confirmation text does not match.</p>
              )}
            </div>

            <div className="flex gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={closeRetireWarehouseModal}
                disabled={Boolean(retiringWarehouseId)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                className="flex-1"
                onClick={handleRetireWarehouseSubmit}
                disabled={!canSubmit}
              >
                {retiringWarehouseId ? "Processing..." : actionLabel}
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // Calculate summary stats
  const totalProducts = inventoryItems.reduce(
    (sum, item) => sum + item.quantity,
    0,
  );
  const totalValue = inventoryItems.reduce(
    (sum, item) => sum + item.quantity * (item.unitCost || 0),
    0,
  );
  const lowStockItems = inventoryItems.filter(
    (item) => item.quantity <= (item.reorderPoint || 0),
  ).length;

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {isLoading && (
        <section className="bg-card/95 backdrop-blur-md rounded-2xl border border-border/50 shadow-xl overflow-hidden">
          <div className="p-8 border-b border-border/50 bg-gradient-to-r from-primary/5 to-transparent">
            <div className="flex items-center gap-3">
              <Building2 className="w-6 h-6 text-primary" />
              <h2 className="text-2xl font-bold text-foreground">Warehouse Management</h2>
            </div>
            <p className="text-sm text-muted-foreground mt-1">
              Manage your warehouses and track inventory across all locations
            </p>
          </div>
          <div className="p-6 space-y-6">
            <div className="flex items-center justify-center gap-3 py-16">
              <Loader2 className="w-5 h-5 animate-spin text-primary" />
              <span className="text-sm text-muted-foreground">Loading warehouse data...</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              {[...Array(4)].map((_, i) => (
                <div key={i} className="bg-card p-5 rounded-lg border animate-pulse">
                  <div className="h-3 w-24 bg-muted rounded mb-3" />
                  <div className="h-7 w-16 bg-muted rounded" />
                </div>
              ))}
            </div>
            {(showWarehouseList || showFlowConfiguration) && (
              <div className="rounded-xl border bg-card overflow-hidden">
                <div className="px-4 py-3 border-b bg-muted/30">
                  <div className="h-3 w-32 bg-muted rounded animate-pulse" />
                </div>
                <div className="divide-y divide-border">
                  {[...Array(3)].map((_, i) => (
                    <div key={i} className="px-4 py-4 flex items-center gap-4 animate-pulse">
                      <div className="h-4 w-4 bg-muted rounded" />
                      <div className="h-4 w-32 bg-muted rounded" />
                      <div className="h-4 w-20 bg-muted rounded" />
                      <div className="ml-auto h-4 w-16 bg-muted rounded" />
                    </div>
                  ))}
                </div>
              </div>
            )}
            {showWorkspaceArea && (
              <div className="rounded-xl border bg-card p-5 space-y-4 animate-pulse">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 bg-muted rounded-lg" />
                  <div className="space-y-2">
                    <div className="h-5 w-48 bg-muted rounded" />
                    <div className="h-3 w-32 bg-muted rounded" />
                  </div>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {[...Array(8)].map((_, i) => (
                    <div key={i} className="h-24 bg-muted rounded-lg" />
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {!isLoading && (
      <section className="bg-card/95 backdrop-blur-md rounded-2xl border border-border/50 shadow-xl overflow-hidden">
        <div className="p-8 border-b border-border/50 bg-gradient-to-r from-primary/5 to-transparent">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold text-foreground flex items-center gap-3">
                <Building2 className="w-6 h-6 text-primary" />
                Warehouse Management
              </h2>
              <p className="text-sm text-muted-foreground mt-1">
                Manage your warehouses and track inventory across all locations
              </p>
            </div>
          </div>
        </div>

        <div className="p-6 space-y-6">
          {showFlowConfiguration && (
            <div className="rounded-2xl border border-border bg-card/70 p-4 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <h3 className="text-lg font-semibold text-foreground">Warehouse Operating Flow</h3>
                  <p className="text-sm text-muted-foreground">
                    Define the operating route from source to destination. The source warehouse controls item movement and transfer requests.
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-muted-foreground">
                    <span className="rounded-md border border-border bg-background px-2 py-1">
                      {flowWarehouseSequence.length} warehouse
                      {flowWarehouseSequence.length === 1 ? "" : "s"} in current flow
                    </span>
                    {isFlowEditing && canEditOperatingFlow && (
                      <span className="rounded-md border border-primary/30 bg-primary/10 px-2 py-1 text-primary">
                        {hasFlowOrderChanges
                          ? `${flowOrderChangeCount} pending change${flowOrderChangeCount === 1 ? "" : "s"}`
                          : "No order changes yet"}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  {isFlowEditing && canEditOperatingFlow ? (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setIsFlowEditing(false)}
                        disabled={isFlowOrderSaving}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        onClick={handleFlowOrderSave}
                        disabled={isFlowOrderSaving || !hasFlowOrderChanges}
                      >
                        {isFlowOrderSaving ? "Saving..." : "Save Order"}
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setEditingWarehouseId(null);
                          setEditingInventoryId(null);
                          setFormData({
                            warehouseRole: "fulfillment",
                          });
                          setActiveModal("warehouse");
                        }}
                      >
                        Add Warehouse
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setIsFlowEditing(true)}
                        disabled={!canEditOperatingFlow}
                      >
                        Edit Flow
                      </Button>
                    </>
                  )}
                </div>
              </div>

              {!canEditOperatingFlow && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/40 dark:bg-amber-900/20 dark:text-amber-200">
                  Flow updates are restricted to owner and super-admin accounts.
                </div>
              )}

              {isFlowEditing && canEditOperatingFlow && (
                <div className="rounded-lg border border-primary/20 bg-primary/[0.04] px-3 py-2.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <p className="inline-flex items-center gap-2 rounded-md border border-primary/25 bg-primary/5 px-2 py-1 text-primary">
                      <ArrowRightLeft className="h-3.5 w-3.5" />
                      Drag cards to reorder.
                    </p>
                    <p>Card order updates the warehouse flow sequence after save.</p>
                    {draggedFlowWarehousePreview && (
                      <p className="rounded-md border border-primary/30 bg-primary/10 px-2 py-1 font-medium text-primary">
                        Dragging {draggedFlowWarehousePreview.warehouse.name}. Drop it on another card.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {isDraftSupplyHubMisplaced && supplyHubWarehouse && (
                <div className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 dark:border-amber-700/50 dark:bg-amber-900/20 px-3 py-2.5 text-sm text-amber-800 dark:text-amber-200">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                  <span>
                    <strong className="font-semibold">{supplyHubWarehouse.name}</strong> (Supply Hub) is no longer at the start of the flow. The supply hub should always be the source — this may affect transfer requests and inventory movements.
                  </span>
                </div>
              )}

              {flowRenderedWarehouses.length === 0 ? (
                <div className="rounded-xl border border-border bg-background px-4 py-3 text-sm text-muted-foreground">
                  Add warehouses to build the operating flow.
                </div>
              ) : (
                <div className="rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/[0.08] via-background to-violet-500/[0.06] p-4 md:p-5 dark:border-primary/30 dark:from-primary/10 dark:via-background dark:to-violet-500/10">
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-10 lg:gap-x-12 gap-y-4">
                    {flowRenderedWarehouses.map((warehouse, index) => {
                      const warehouseId = String(warehouse.id);
                      const isDraggedCard =
                        String(draggedFlowWarehouseId) === warehouseId;
                      const isDropTarget =
                        isFlowEditing &&
                        String(flowDragTargetWarehouseId) === warehouseId &&
                        !isDraggedCard;
                      const role = resolveWarehouseFlowRole(
                        warehouse,
                        index,
                        flowRenderedWarehouses.length,
                      );
                      const roleLabel = getWarehouseRoleLabel(warehouse.warehouseRole);
                      const roleTone = getWarehouseFlowTone(index);
                      const FlowIcon = getWarehouseFlowIcon(warehouse, role);
                      const stageTitle = getWarehouseFlowStageTitle(warehouse, role);
                      const isPreviewOpen =
                        String(flowPreviewWarehouseId) === String(warehouseId);
                      const isLastNode = index === flowRenderedWarehouses.length - 1;
                      const showArrowOnMd = !isLastNode && index % 2 === 0;
                      const showArrowOnLg = !isLastNode && index % 3 !== 2;

                      return (
                        <div
                          key={warehouse.id}
                          className={`relative transition-opacity ${
                            isFlowEditing ? "cursor-grab active:cursor-grabbing" : ""
                          } ${isDraggedCard ? "opacity-0" : "opacity-100"}`}
                          draggable={isFlowEditing && canEditOperatingFlow}
                          onDragStart={(event) => handleFlowDragStart(event, warehouseId)}
                          onDrag={(event) => {
                            if (!isFlowEditing || !isDraggedCard) {
                              return;
                            }
                            if (event.clientX > 0 || event.clientY > 0) {
                              setFlowDragPointer({ x: event.clientX, y: event.clientY });
                            }
                          }}
                          onDragEnd={handleFlowDragEnd}
                          onDragOver={(event) => {
                            if (isFlowEditing) {
                              event.preventDefault();
                              if (event.clientX > 0 || event.clientY > 0) {
                                setFlowDragPointer({ x: event.clientX, y: event.clientY });
                              }
                              setFlowDragTargetWarehouseId(warehouseId);
                            }
                          }}
                          onDrop={(event) => {
                            event.preventDefault();
                            handleFlowDrop(warehouseId);
                          }}
                        >
                          <div className="w-full">
                            <div
                              className={`relative z-10 h-[110px] rounded-xl border-[3px] p-3 transition-all ${roleTone.frame} ${
                                isDropTarget
                                  ? "ring-2 ring-primary/60 ring-offset-2 ring-offset-background shadow-lg"
                                  : isDraftSupplyHubMisplaced && warehouse.warehouseRole === "supply"
                                    ? "ring-2 ring-amber-400/70 ring-offset-2 ring-offset-background"
                                    : ""
                              }`}
                            >
                              <div className="pointer-events-none absolute left-3 -top-8 z-20 flex flex-col items-center">
                                <div
                                  className={`flex h-14 w-14 items-center justify-center rounded-full border-[4px] bg-background text-base font-bold shadow-sm ${roleTone.circle}`}
                                >
                                  {String(index + 1).padStart(2, "0")}
                                </div>
                                <div className={`h-4 w-[3px] ${roleTone.stem}`} />
                              </div>

                              <div className="absolute right-2 top-2 flex items-center gap-1">
                                {isDropTarget && (
                                  <span className="rounded-md border border-primary/25 bg-primary/10 px-2 py-1 text-[10px] font-medium text-primary">
                                    Drop here
                                  </span>
                                )}
                                <AdminActionButton
                                  variant="edit"
                                  onClick={() => handleWarehouseEdit(warehouse)}
                                  title={`Edit ${warehouse.name}`}
                                  ariaLabel={`Edit ${warehouse.name}`}
                                />
                                <AdminActionButton
                                  variant="view"
                                  onClick={() =>
                                    setFlowPreviewWarehouseId((current) =>
                                      current === warehouseId ? null : warehouseId,
                                    )
                                  }
                                  title={isPreviewOpen ? "Hide details" : "View details"}
                                  ariaLabel={isPreviewOpen ? `Hide ${warehouse.name} details` : `View ${warehouse.name} details`}
                                />
                              </div>

                              <div className="flex h-full items-center gap-3 pr-16">
                                <div
                                  className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-md border-2 ${roleTone.inner}`}
                                >
                                  <FlowIcon className={`h-7 w-7 ${roleTone.icon}`} />
                                </div>
                                <div className="min-w-0">
                                  <p className="text-[11px] uppercase tracking-[0.14em] text-foreground/70">
                                    {stageTitle}
                                  </p>
                                  <p className="truncate text-base font-semibold text-foreground">
                                    {warehouse.name}
                                  </p>
                                  <div className="mt-1 flex items-center gap-1 flex-wrap">
                                    <span
                                      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] uppercase tracking-wide ${roleTone.inner} ${roleTone.icon}`}
                                    >
                                      {roleLabel}
                                    </span>
                                    {warehouse.warehouseRole === "supply" ? (
                                      <span className="inline-flex items-center rounded-md border border-violet-300 bg-violet-50 dark:bg-violet-900/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-violet-700 dark:text-violet-300">
                                        Supply Hub
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center rounded-md border border-sky-300 bg-sky-50 dark:bg-sky-900/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-sky-700 dark:text-sky-300">
                                        Fulfillment
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>

                          {!isLastNode && (
                            <div
                              className={`pointer-events-none absolute left-full ml-2 top-[58px] hidden items-center md:flex lg:hidden ${showArrowOnMd ? "opacity-100" : "opacity-0"}`}
                            >
                              <div className={`h-[3px] w-4 ${roleTone.line}`} />
                              <ArrowRight className={`h-4 w-4 ${roleTone.icon}`} />
                            </div>
                          )}

                          {!isLastNode && (
                            <div
                              className={`pointer-events-none absolute left-full ml-2 top-[58px] hidden items-center lg:flex ${showArrowOnLg ? "opacity-100" : "opacity-0"}`}
                            >
                              <div className={`h-[3px] w-4 ${roleTone.line}`} />
                              <ArrowRight className={`h-4 w-4 ${roleTone.icon}`} />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {isFlowEditing &&
                draggedFlowWarehousePreview &&
                flowDragPointer &&
                flowDragCardSize && (
                  <div
                    ref={flowDragOverlayRef}
                    className="pointer-events-none fixed z-[90]"
                  >
                    <div
                      className={`relative h-full rounded-xl border-[3px] p-3 shadow-2xl ring-2 ring-primary/50 backdrop-blur-sm -rotate-1 ${draggedFlowWarehousePreview.roleTone.frame}`}
                    >
                      <div className="pointer-events-none absolute left-3 -top-8 z-20 flex flex-col items-center">
                        <div
                          className={`flex h-14 w-14 items-center justify-center rounded-full border-[4px] bg-background text-base font-bold shadow-sm ${draggedFlowWarehousePreview.roleTone.circle}`}
                        >
                          {draggedFlowWarehousePreview.orderLabel}
                        </div>
                        <div className={`h-4 w-[3px] ${draggedFlowWarehousePreview.roleTone.stem}`} />
                      </div>
                      <div className="absolute right-2 top-2 rounded-md border border-primary/30 bg-primary/10 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-primary">
                        Dragging
                      </div>
                      <div className="flex h-full items-center gap-3 pr-24">
                        <div
                          className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-md border-2 ${draggedFlowWarehousePreview.roleTone.inner}`}
                        >
                          <draggedFlowWarehousePreview.FlowIcon
                            className={`h-7 w-7 ${draggedFlowWarehousePreview.roleTone.icon}`}
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] uppercase tracking-[0.14em] text-foreground/70">
                            {draggedFlowWarehousePreview.stageTitle}
                          </p>
                          <p className="truncate text-base font-semibold text-foreground">
                            {draggedFlowWarehousePreview.warehouse.name}
                          </p>
                          <span
                            className={`mt-1 inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] uppercase tracking-wide ${draggedFlowWarehousePreview.roleTone.inner} ${draggedFlowWarehousePreview.roleTone.icon}`}
                          >
                            {draggedFlowWarehousePreview.roleLabel}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
            </div>
          )}

          {showSummaryCards && (
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-card p-5 rounded-lg border">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Warehouses</p>
              <div className="flex items-center gap-2 mt-2">
                <Building2 className="w-4 h-4 text-muted-foreground" />
                <p className="text-2xl font-bold text-foreground">{warehouses.length}</p>
              </div>
            </div>
            <div className="bg-card p-5 rounded-lg border">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Stock Units</p>
              <div className="flex items-center gap-2 mt-2">
                <Package className="w-4 h-4 text-blue-500" />
                <p className="text-2xl font-bold text-blue-600 dark:text-blue-400">{totalProducts.toLocaleString()}</p>
              </div>
            </div>
            <div className="bg-card p-5 rounded-lg border">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Inventory Value</p>
              <div className="flex items-center gap-2 mt-2">
                <span className="text-base font-bold text-green-500">₱</span>
                <p className="text-2xl font-bold text-green-600 dark:text-green-400">{formatCurrency(totalValue).replace("₱", "").trim()}</p>
              </div>
            </div>
            <div className="bg-card p-5 rounded-lg border">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Low Stock Items</p>
              <div className="flex items-center gap-2 mt-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                <p className={`text-2xl font-bold ${lowStockItems > 0 ? "text-amber-600 dark:text-amber-400" : "text-foreground"}`}>{lowStockItems}</p>
              </div>
            </div>
            </div>
          )}

          {showWarehouseList && (
            <div className="rounded-xl border bg-card overflow-hidden">
              <div className="px-4 py-3 border-b bg-muted/30">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">Warehouse Overview</p>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        navigate("/admin/warehouses-operating-flow", {
                          state: { createWarehouse: true } as WarehouseNavigationState,
                        })
                      }
                    >
                      Add Warehouse
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => navigate("/admin/warehouses-operating-flow")}
                    >
                      Manage Operating Flow
                    </Button>
                  </div>
                </div>
                <div className="mt-3 relative">
                  <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={warehouseSearch}
                    onChange={(e) => setWarehouseSearch(e.target.value)}
                    placeholder="Search warehouse, type, city"
                    className="w-full pl-9 pr-3 py-2 border border-input rounded-lg bg-background text-sm"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-muted/20 text-xs uppercase tracking-wide text-muted-foreground">
                      <th className="px-4 py-3 text-left">Warehouse</th>
                      <th className="px-4 py-3 text-left">Type</th>
                      <th className="px-4 py-3 text-left">Location</th>
                      <th className="px-4 py-3 text-right">Units</th>
                      <th className="px-4 py-3 text-right">Value</th>
                      <th className="px-4 py-3 text-right">Low Stock Items</th>
                      <th className="px-4 py-3 text-left">Utilization</th>
                      <th className="px-4 py-3 text-right w-[180px]">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {warehouseCards.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-10 text-center text-muted-foreground">
                          No warehouses match your search.
                        </td>
                      </tr>
                    ) : (
                      paginatedWarehouseCards.map(({ warehouse, units, value, lowStockCount }) => {
                        const isActive = selectedWarehouseId === warehouse.id;
                        const utilization = Math.min(100, Math.max(0, warehouse.utilizationRate || 0));
                        return (
                          <tr
                            key={warehouse.id}
                            className={`transition-colors ${isActive ? "bg-primary/5" : "hover:bg-muted/20"}`}
                          >
                            <td className="px-4 py-3">
                              <p className="font-semibold text-foreground">{warehouse.name}</p>
                              <p className="text-xs text-muted-foreground mt-1">{warehouse.manager || "No manager"}</p>
                            </td>
                            <td className="px-4 py-3 text-xs">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {warehouse.warehouseRole === "supply" ? (
                                  <span className="inline-flex items-center rounded-full border border-violet-300 bg-violet-50 dark:bg-violet-900/20 px-2 py-0.5 text-[10px] font-semibold text-violet-700 dark:text-violet-300">
                                    Supply Hub
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center rounded-full border border-sky-300 bg-sky-50 dark:bg-sky-900/20 px-2 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                                    Fulfillment
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-start gap-1.5 text-muted-foreground">
                                <MapPin className="w-3.5 h-3.5 mt-0.5" />
                                <span className="text-xs">
                                  {warehouse.location.address || warehouse.location.city || "No location"}
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right font-medium">{units.toLocaleString()}</td>
                            <td className="px-4 py-3 text-right font-medium">{formatCurrency(value)}</td>
                            <td className="px-4 py-3 text-right">
                              <span className={lowStockCount > 0 ? "text-amber-600 font-medium" : "text-muted-foreground"}>
                                {lowStockCount.toLocaleString()}
                              </span>
                            </td>
                            <td className="px-4 py-3 min-w-[170px]">
                              <div className="flex items-center justify-between text-[11px] text-muted-foreground mb-1">
                                <span>{utilization.toFixed(0)}%</span>
                              </div>
                              <div className="h-2 rounded-full bg-muted overflow-hidden">
                                <div
                                  className={`h-full ${getUtilizationWidthClass(utilization)} ${
                                    utilization >= 90 ? "bg-red-500" : "bg-emerald-500"
                                  }`}
                                />
                              </div>
                            </td>
                            <td className="px-4 py-3 w-[180px]">
                              <div className="ml-auto flex w-[156px] items-center justify-end gap-2">
                                <div className="flex w-28 justify-end">
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant={isActive ? "default" : "outline"}
                                    className="group h-9 w-9 gap-0 hover:w-28 hover:gap-2 overflow-hidden transition-[width,gap] duration-300 ease-out"
                                    onClick={() => handleWarehouseView(warehouse)}
                                    title={`Manage ${warehouse.name}`}
                                    aria-label={`Manage ${warehouse.name}`}
                                  >
                                    <Package className="w-4 h-4 shrink-0" />
                                    <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 transition-all duration-300 group-hover:max-w-[72px] group-hover:opacity-100">
                                      Manage
                                    </span>
                                  </Button>
                                </div>
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  className="h-9 w-9 group hover:bg-amber-50 dark:hover:bg-amber-900/20"
                                  onClick={() => handleWarehouseEditAction(warehouse)}
                                  title={`Edit ${warehouse.name}`}
                                  aria-label={`Edit ${warehouse.name}`}
                                >
                                  <Edit className="w-4 h-4 text-amber-600 group-hover:text-amber-700" />
                                </Button>
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  disabled={
                                    !canEditOperatingFlow ||
                                    retiringWarehouseId === warehouse.id
                                  }
                                  className="h-9 w-9 group hover:bg-red-50 dark:hover:bg-red-900/20"
                                  onClick={() => handleWarehouseRetire(warehouse)}
                                  title={`Delete/Deactivate ${warehouse.name}`}
                                  aria-label={`Delete/Deactivate ${warehouse.name}`}
                                >
                                  <Trash2
                                    className={`w-4 h-4 text-red-600 group-hover:text-red-700 ${
                                      retiringWarehouseId === warehouse.id
                                        ? "animate-spin"
                                        : ""
                                    }`}
                                  />
                                </Button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              {warehouseCards.length > 0 && (
                <div className="px-4 py-3 border-t bg-muted/10 flex items-center justify-between text-xs">
                  <p className="text-muted-foreground">
                    Showing {warehousePageStart}-{warehousePageEnd} of {warehouseCards.length} warehouses
                  </p>
                  {renderPaginationFooter(
                    normalizedWarehouseListPage,
                    totalWarehousePages,
                    (page) => setWarehouseListPage(page),
                  )}
                </div>
              )}
            </div>
          )}

          {showWorkspaceArea && (
            <section className="space-y-6">
              {!selectedWarehouse ? (
                <div className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">
                  Select a warehouse context to proceed.
                  <div className="mt-3 max-w-sm">
                    <select
                      value={selectedWarehouseId || ""}
                      disabled={isManagerSingleWarehouse}
                      onChange={(e) => setWarehouseContext(e.target.value || null)}
                      className="w-full px-3 py-2 border border-input rounded-lg bg-background text-sm disabled:opacity-50"
                      aria-label="Warehouse context selector"
                    >
                      <option value="">Select warehouse</option>
                      {visibleWarehouses.map((warehouse) => (
                        <option key={warehouse.id} value={warehouse.id}>
                          {warehouse.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ) : (
                <>
                  <div className="rounded-xl border bg-card p-5">
                    <div className="flex items-start gap-4">
                      <div className="flex-1 min-w-0 space-y-2">
                        <p className="text-xs uppercase tracking-wide text-muted-foreground">
                          {showInventoryTable ? "Inventory Workspace" : "Activity Workspace"}
                        </p>
                        <div className="flex items-start gap-3">
                          <div className="mt-0.5 rounded-lg border border-primary/25 bg-primary/10 p-2 text-primary">
                            <Building2 className="w-4 h-4" />
                          </div>
                          <div>
                            <h3 className="text-xl font-semibold text-foreground">Managing: {selectedWarehouse.name}</h3>
                            <p className="text-sm text-muted-foreground mt-1">
                              {formatWarehouseLocation(selectedWarehouse.location)}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="w-[320px] xl:w-[340px] shrink-0 space-y-2">
                        <label className="block text-xs uppercase tracking-wide text-muted-foreground" htmlFor="warehouse-context-selector">
                          Switch Warehouse
                        </label>
                        <select
                          id="warehouse-context-selector"
                          value={selectedWarehouseId || ""}
                          disabled={isManagerSingleWarehouse}
                          onChange={(e) => setWarehouseContext(e.target.value || null)}
                          className="w-full px-3 py-2 border border-input rounded-lg bg-background text-sm disabled:opacity-50"
                          aria-label="Warehouse context selector"
                        >
                          {visibleWarehouses.map((warehouse) => (
                            <option key={warehouse.id} value={warehouse.id}>
                              {warehouse.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                  {showInventoryTable && (
                    <WarehouseInventoryPanel
                      selectedWarehouse={selectedWarehouse}
                      isSelectedWarehouseFlowSource={isSelectedWarehouseSupplyHub}
                      flowSourceWarehouse={supplyHubWarehouse}
                      transferDestinationOptions={transferDestinationOptions}
                      filteredEconomics={filteredSelectedWarehouseEconomics}
                      paginatedEconomics={paginatedSelectedWarehouseEconomics}
                      selectedInventory={selectedInventory}
                      selectedInventoryWithEconomics={selectedInventoryWithEconomics}
                      pageStart={inventoryPageStart}
                      pageEnd={inventoryPageEnd}
                      currentPage={normalizedInventoryPage}
                      totalPages={totalInventoryPages}
                      onPageChange={setInventoryPage}
                      search={inventorySearch}
                      onSearchChange={setInventorySearch}
                      actionTab={inventoryActionTab}
                      onActionTabChange={setInventoryActionTab}
                      movementType={movementType}
                      onMovementTypeChange={setMovementType}
                      movementQuantity={movementQuantity}
                      onMovementQuantityChange={setMovementQuantity}
                      movementCost={movementCost}
                      onMovementCostChange={setMovementCost}
                      actionNotes={actionNotes}
                      onActionNotesChange={setActionNotes}
                      isActionSubmitting={isActionSubmitting}
                      onSaveMovement={handleSaveMovement}
                      transferDestinationId={transferDestinationWarehouseId}
                      onTransferDestinationIdChange={setTransferDestinationWarehouseId}
                      transferQuantity={transferQuantity}
                      onTransferQuantityChange={setTransferQuantity}
                      transferReasonCode={transferReasonCode}
                      onTransferReasonCodeChange={setTransferReasonCode}
                      transferNotes={transferNotes}
                      onTransferNotesChange={setTransferNotes}
                      isTransferSubmitting={isTransferSubmitting}
                      onCreateTransfer={handleCreateTransferOrder}
                      onSaveItemEdit={handleSaveItemEdit}
                      onSelectItem={handleInventoryView}
                      onViewDetails={handleInventoryDetailsView}
                      onDeleteItem={handleInventoryDelete}
                      onAddProduct={handleAddInventoryItem}
                      formatCurrency={formatCurrency}
                      normalizeDisplayText={normalizeDisplayText}
                      normalizeSkuText={normalizeSkuText}
                    />
                  )}
                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                    {showActivityCard && (
                      <div className="xl:col-span-12 space-y-6">
                        <div className="rounded-xl border bg-card overflow-hidden">
                        <div className="px-4 py-3 border-b bg-muted/20 flex items-center justify-between gap-2">
                          <p className="text-xs uppercase tracking-wide text-muted-foreground">Warehouse Activity</p>
                          <p className="text-xs text-muted-foreground">
                            {activityTab === "product_movements"
                              ? `${selectedWarehouseTransferOrders.length} requests`
                              : activityTab === "pricing_history"
                                ? `${pricingHistory.length} pricing records`
                                : `${movements.length} stock logs`}
                          </p>
                        </div>

                        <div className="px-3 py-2 border-b bg-background/80 grid grid-cols-3 gap-2">
                          <button
                            type="button"
                            onClick={() => setActivityTab("product_movements")}
                            className={`text-xs px-2 py-2 rounded-md border transition-colors ${
                              activityTab === "product_movements"
                                ? "border-primary bg-primary/10 text-primary"
                                : "border-border text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            Requests
                          </button>
                          <button
                            type="button"
                            onClick={() => setActivityTab("pricing_history")}
                            className={`text-xs px-2 py-2 rounded-md border transition-colors ${
                              activityTab === "pricing_history"
                                ? "border-primary bg-primary/10 text-primary"
                                : "border-border text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            Pricing
                          </button>
                          <button
                            type="button"
                            onClick={() => setActivityTab("stock_logs")}
                            className={`text-xs px-2 py-2 rounded-md border transition-colors ${
                              activityTab === "stock_logs"
                                ? "border-primary bg-primary/10 text-primary"
                                : "border-border text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            Stock Logs
                          </button>
                        </div>

                        <div className="max-h-80 overflow-y-auto divide-y divide-border">
                          {activityTab === "product_movements" && (
                            <>
                              {isTransferLoading ? (
                                <p className="px-3 py-4 text-sm text-muted-foreground">Loading requests...</p>
                              ) : selectedWarehouseTransferOrders.length === 0 ? (
                                <p className="px-3 py-4 text-sm text-muted-foreground">No movement requests yet for this warehouse.</p>
                              ) : (
                                <div className="overflow-x-auto">
                                  <table className="w-full text-sm">
                                    <thead>
                                      <tr className="border-b bg-muted/20 text-xs uppercase tracking-wide text-muted-foreground">
                                        <th className="px-3 py-2 text-left">Transfer</th>
                                        <th className="px-3 py-2 text-left">Route</th>
                                        <th className="px-3 py-2 text-left">Quantities</th>
                                        <th className="px-3 py-2 text-left min-w-[430px]">Personnel Checkpoints</th>
                                        <th className="px-3 py-2 text-left">Actions</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-border">
                                      {paginatedMovementRequests.map((order) => {
                                        const isSourceContext =
                                          String(order.source_warehouse) === String(selectedWarehouseId);
                                        const isDestinationContext =
                                          String(order.destination_warehouse) === String(selectedWarehouseId);

                                        const canSubmit = order.status === "draft" && isSourceContext;
                                        const canApproveReject =
                                          order.status === "pending_approval" && isSourceContext;
                                        const canShip = order.status === "approved" && isSourceContext;
                                        const canReceiveAll =
                                          (order.status === "in_transit" ||
                                            order.status === "partially_received") &&
                                          isDestinationContext;
                                        const canComplete = canReceiveAll && isDestinationContext;
                                        const canCancel =
                                          (order.status === "draft" ||
                                            order.status === "pending_approval" ||
                                            order.status === "approved") &&
                                          isSourceContext;
                                        const checkpoints = getTransferCheckpoints(order);

                                        return (
                                          <tr key={order.id} className="align-top">
                                            <td className="px-3 py-3">
                                              <p className="font-semibold text-foreground">{order.movement_number || order.transfer_number}</p>
                                              <span className="mt-1 inline-flex rounded-full bg-muted px-2 py-0.5 text-[11px] uppercase tracking-wide text-muted-foreground">
                                                {formatTransferStatus(order.status)}
                                              </span>
                                              <p className="mt-2 text-xs text-muted-foreground">
                                                {new Date(order.created_at).toLocaleString()}
                                              </p>
                                            </td>
                                            <td className="px-3 py-3 text-xs text-muted-foreground">
                                              <p>{order.source_warehouse_name}</p>
                                              <p className="my-1">to</p>
                                              <p>{order.destination_warehouse_name}</p>
                                            </td>
                                            <td className="px-3 py-3 text-xs">
                                              <p><span className="text-muted-foreground">Requested:</span> {order.total_requested_quantity.toLocaleString()}</p>
                                              <p><span className="text-muted-foreground">Shipped:</span> {order.total_shipped_quantity.toLocaleString()}</p>
                                              <p><span className="text-muted-foreground">Received:</span> {order.total_received_quantity.toLocaleString()}</p>
                                            </td>
                                            <td className="px-3 py-3">
                                              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                                {checkpoints.map((checkpoint) => {
                                                  const tone = getCheckpointTone(checkpoint.status);
                                                  return (
                                                    <div key={checkpoint.key} className={`rounded-lg border px-3 py-2 text-xs ${tone.card}`}>
                                                      <div className="flex items-center justify-between gap-2">
                                                        <div className="flex items-center gap-1.5">
                                                          {checkpoint.icon}
                                                          <p className="font-semibold text-foreground">{checkpoint.title}</p>
                                                        </div>
                                                        <div className="flex items-center gap-1">
                                                          {tone.icon}
                                                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${tone.badge}`}>
                                                            {tone.label}
                                                          </span>
                                                        </div>
                                                      </div>
                                                      <p className="mt-1 text-muted-foreground">{checkpoint.description}</p>
                                                      <p className="mt-1 text-foreground">By: {checkpoint.actor}</p>
                                                      <p className="text-muted-foreground">
                                                        {checkpoint.at ? new Date(checkpoint.at).toLocaleString() : "No timestamp yet"}
                                                      </p>
                                                    </div>
                                                  );
                                                })}
                                              </div>
                                            </td>
                                            <td className="px-3 py-3">
                                              <div className="flex flex-wrap gap-1">
                                                {canSubmit && (
                                                  <Button type="button" size="sm" variant="outline" onClick={() => handleTransferAction(order, "submit")} disabled={isTransferSubmitting}>
                                                    <Send className="w-3 h-3 mr-1" />
                                                    Submit
                                                  </Button>
                                                )}
                                                {canApproveReject && (
                                                  <Button type="button" size="sm" variant="outline" onClick={() => handleTransferAction(order, "approve")} disabled={isTransferSubmitting}>
                                                    <CheckCircle2 className="w-3 h-3 mr-1" />
                                                    Approve
                                                  </Button>
                                                )}
                                                {canApproveReject && (
                                                  <Button type="button" size="sm" variant="outline" onClick={() => handleTransferAction(order, "reject")} disabled={isTransferSubmitting}>
                                                    Reject
                                                  </Button>
                                                )}
                                                {canShip && (
                                                  <Button type="button" size="sm" variant="outline" onClick={() => handleTransferAction(order, "ship")} disabled={isTransferSubmitting}>
                                                    <Truck className="w-3 h-3 mr-1" />
                                                    Ship
                                                  </Button>
                                                )}
                                                {canReceiveAll && (
                                                  <Button type="button" size="sm" variant="outline" onClick={() => handleTransferAction(order, "receive_all")} disabled={isTransferSubmitting}>
                                                    Receive All
                                                  </Button>
                                                )}
                                                {canComplete && (
                                                  <Button type="button" size="sm" variant="outline" onClick={() => handleTransferAction(order, "complete")} disabled={isTransferSubmitting}>
                                                    Complete
                                                  </Button>
                                                )}
                                                {canCancel && (
                                                  <Button type="button" size="sm" variant="outline" onClick={() => handleTransferAction(order, "cancel")} disabled={isTransferSubmitting}>
                                                    Cancel
                                                  </Button>
                                                )}
                                              </div>
                                            </td>
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                </div>
                              )}
                            </>
                          )}

                          {activityTab === "pricing_history" && (
                            <>
                              {isPricingHistoryLoading ? (
                                <p className="px-3 py-4 text-sm text-muted-foreground">Loading pricing history...</p>
                              ) : pricingHistory.length === 0 ? (
                                <p className="px-3 py-4 text-sm text-muted-foreground">No pricing changes recorded for this product yet.</p>
                              ) : (
                                paginatedPricingHistory.map((entry) => (
                                  <div key={entry.id} className="px-3 py-3 text-xs">
                                    <p className="font-medium text-foreground">
                                      {formatCurrency(entry.previous_base_price)} to {formatCurrency(entry.new_base_price)}
                                    </p>
                                    <p className="text-muted-foreground mt-1">
                                      Cost: {formatCurrency(entry.weighted_unit_cost_at_change)} | Margin floor: {entry.minimum_margin_pct}%
                                    </p>
                                    <p className="text-muted-foreground mt-1">
                                      {entry.changed_by_name} on {new Date(entry.changed_at).toLocaleString()}
                                    </p>
                                  </div>
                                ))
                              )}
                            </>
                          )}

                          {activityTab === "stock_logs" && (
                            <>
                              {movements.length === 0 ? (
                                <p className="px-3 py-4 text-sm text-muted-foreground">No stock logs yet.</p>
                              ) : (
                                paginatedStockLogs.map((entry) => (
                                  <div key={entry.id} className="px-3 py-3 text-xs">
                                    <p className="font-medium text-foreground">
                                      {entry.movement_type} {entry.quantity_delta > 0 ? `+${entry.quantity_delta}` : entry.quantity_delta}
                                    </p>
                                    <p className="text-muted-foreground mt-1">
                                      {normalizeSkuText(entry.sku)} | Qty after: {entry.quantity_after}
                                    </p>
                                    <p className="text-muted-foreground mt-1">
                                      By: {entry.performed_by_name || "System"}
                                    </p>
                                  </div>
                                ))
                              )}
                            </>
                          )}
                        </div>

                        <div className="px-3 py-2 border-t bg-muted/10 flex items-center justify-between text-xs">
                          <p className="text-muted-foreground">
                            Showing {activityPageStart}-{activityPageEnd} of {totalCurrentActivityItems} entries
                          </p>
                          {renderPaginationFooter(
                            normalizedActivityPage,
                            totalActivityPages,
                            (page) => setActivityPage(page),
                          )}
                        </div>
                        </div>
                      </div>
                      )}
                  </div>
                </>
              )}
            </section>
          )}
        </div>
      </section>
      )}

      {/* Supply Hub Misplacement Warning Modal */}
      {showFlowSaveWarning && supplyHubWarehouse && (
        <div
          className="fixed inset-0 !m-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowFlowSaveWarning(false);
          }}
        >
          <div
            className="bg-card rounded-2xl border border-border shadow-2xl w-full max-w-md overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-6 border-b border-border">
              <div className="flex items-center gap-3">
                <div>
                  <h2 className="text-xl font-semibold text-foreground">Supply Hub Out of Position</h2>
                  <p className="text-sm text-muted-foreground mt-0.5">{supplyHubWarehouse.name}</p>
                </div>
              </div>
              <button
                onClick={() => setShowFlowSaveWarning(false)}
                title="Close modal"
                aria-label="Close modal"
                className="size-8 rounded-lg hover:bg-muted transition-colors flex items-center justify-center text-muted-foreground hover:text-foreground"
                disabled={isFlowOrderSaving}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-sm text-muted-foreground">
                The supply hub is the source warehouse that controls item movement and transfer requests. Placing it outside the first position may disrupt inventory routing.
              </p>
              <div className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-900/20 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
                <strong className="font-semibold">{supplyHubWarehouse.name}</strong> is currently not at the start of the flow.
              </div>
              <div className="flex gap-3 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                  onClick={() => setShowFlowSaveWarning(false)}
                  disabled={isFlowOrderSaving}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  className="flex-1 bg-amber-600 hover:bg-amber-700 text-white"
                  onClick={doFlowOrderSave}
                  disabled={isFlowOrderSaving}
                >
                  {isFlowOrderSaving ? "Saving..." : "Save Anyway"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Modals */}
      {renderModal()}
      {renderFlowWarehouseModal()}
      {renderRetireWarehouseModal()}

      {viewingInventoryWithEconomics && (
        <div
          className="fixed inset-0 !m-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          onClick={() => setViewingInventoryId(null)}
        >
          <div
            className="bg-card rounded-2xl border border-border shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-6 border-b border-border">
              <div>
                <h2 className="text-xl font-semibold text-foreground">Inventory Details</h2>
                <p className="text-xs text-muted-foreground mt-1">
                  {normalizeDisplayText(viewingInventoryWithEconomics.item.productName)}
                </p>
              </div>
              <button
                onClick={() => setViewingInventoryId(null)}
                title="Close modal"
                aria-label="Close modal"
                className="size-8 rounded-lg hover:bg-muted transition-colors flex items-center justify-center text-muted-foreground hover:text-foreground"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto max-h-[calc(90vh-100px)] space-y-4">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-md border p-3">
                  <p className="text-xs text-muted-foreground">SKU</p>
                  <p className="font-medium text-foreground break-all">{normalizeSkuText(viewingInventoryWithEconomics.item.sku)}</p>
                </div>
                <div className="rounded-md border p-3">
                  <p className="text-xs text-muted-foreground">Product ID</p>
                  <p className="font-medium text-foreground break-all">{viewingInventoryWithEconomics.item.productId || "-"}</p>
                </div>
                <div className="rounded-md border p-3">
                  <p className="text-xs text-muted-foreground">Supplier</p>
                  <p className="font-medium text-foreground break-words">{normalizeDisplayText(viewingInventoryWithEconomics.item.supplier || "-")}</p>
                </div>
                <div className="rounded-md border p-3">
                  <p className="text-xs text-muted-foreground">Category</p>
                  <p className="font-medium text-foreground">{normalizeDisplayText(viewingInventoryWithEconomics.item.category || "Uncategorized")}</p>
                </div>
                <div className="rounded-md border p-3">
                  <p className="text-xs text-muted-foreground">Reorder Point</p>
                  <p className="font-medium text-foreground">{viewingInventoryWithEconomics.item.reorderPoint.toLocaleString()}</p>
                </div>
                <div className="rounded-md border p-3">
                  <p className="text-xs text-muted-foreground">Max Stock</p>
                  <p className="font-medium text-foreground">{viewingInventoryWithEconomics.item.maxStock.toLocaleString()}</p>
                </div>
                <div className="rounded-md border p-3">
                  <p className="text-xs text-muted-foreground">Reserved</p>
                  <p className="font-medium text-foreground">{viewingInventoryWithEconomics.item.reservedQuantity.toLocaleString()}</p>
                </div>
                <div className="rounded-md border p-3">
                  <p className="text-xs text-muted-foreground">Status</p>
                  <p className="font-medium text-foreground">{normalizeDisplayText(viewingInventoryWithEconomics.item.status)}</p>
                </div>
                <div className="rounded-md border p-3">
                  <p className="text-xs text-muted-foreground">Unit Cost</p>
                  <p className="font-medium text-foreground">{formatCurrency(viewingInventoryWithEconomics.item.unitCost)}</p>
                </div>
                <div className="rounded-md border p-3">
                  <p className="text-xs text-muted-foreground">Selling Price</p>
                  <p className="font-medium text-foreground">
                    {viewingInventoryWithEconomics.sellingPrice === null
                      ? "Not linked"
                      : formatCurrency(viewingInventoryWithEconomics.sellingPrice)}
                  </p>
                </div>
                <div className="rounded-md border p-3">
                  <p className="text-xs text-muted-foreground">Unit Margin</p>
                  <p className={`font-medium ${
                    viewingInventoryWithEconomics.unitMargin === null
                      ? "text-muted-foreground"
                      : viewingInventoryWithEconomics.unitMargin >= 0
                        ? "text-emerald-600"
                        : "text-red-600"
                  }`}>
                    {viewingInventoryWithEconomics.unitMargin === null
                      ? "-"
                      : formatCurrency(viewingInventoryWithEconomics.unitMargin)}
                  </p>
                </div>
                <div className="rounded-md border p-3">
                  <p className="text-xs text-muted-foreground">Margin %</p>
                  <p className={`font-medium ${
                    viewingInventoryWithEconomics.marginPct === null
                      ? "text-muted-foreground"
                      : viewingInventoryWithEconomics.marginPct >= 0
                        ? "text-emerald-600"
                        : "text-red-600"
                  }`}>
                    {viewingInventoryWithEconomics.marginPct === null
                      ? "-"
                      : `${viewingInventoryWithEconomics.marginPct.toFixed(2)}%`}
                  </p>
                </div>
              </div>

              <p className="text-xs text-muted-foreground">
                Last restocked: {new Date(viewingInventoryWithEconomics.item.lastRestocked).toLocaleString()}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
