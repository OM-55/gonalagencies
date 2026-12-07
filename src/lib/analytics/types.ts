export type AnalyticsDatePreset =
  | "today"
  | "yesterday"
  | "this_week"
  | "last_7d"
  | "this_month"
  | "last_30d"
  | "this_year"
  | "custom";

export type AnalyticsGranularity = "day" | "week" | "month";

export interface AnalyticsFilterState {
  preset: AnalyticsDatePreset;
  startDate: string; // YYYY-MM-DD (IST)
  endDate: string; // YYYY-MM-DD (IST)
  granularity: AnalyticsGranularity;
  status: string; // "" for all
  fulfillment: "" | "delivery" | "store_pickup";
  categoryId: string; // "" for all
  brandId: string; // "" for all
  productId: string; // "" for all (product trend focus)
}

export interface AnalyticsFilterOption {
  id: string;
  name: string;
  meta?: string;
}

export interface AnalyticsFilterOptions {
  categories: AnalyticsFilterOption[];
  brands: AnalyticsFilterOption[];
  products: AnalyticsFilterOption[];
}

export interface SalesCurrentMetrics {
  grossProductSales: number;
  mrpSavings: number;
  discounts: number;
  deliveryCharges: number;
  netOrderValue: number;
  deliveredRevenue: number;
  validOrdersCount: number;
  totalOrdersCount: number;
  averageOrderValue: number;
  showroomSalesRevenue: number;
  showroomSalesUnits: number;
  showroomSalesCount: number;
  combinedStoreRevenue: number;
  codCollectedAmount: number;
  codCollectedCount: number;
  codOutstandingAmount: number;
  codOutstandingCount: number;
  cancelledOrderValue: number;
  cancelledOrderCount: number;
  refundedOrderValue: number;
  refundedOrderCount: number;
  partialRefundCount: number;
  estimatedGrossProfit: number | null;
  costCoveredRevenue: number;
  costCoveredUnits: number;
  totalValidUnits: number;
}

export interface SalesPreviousMetrics {
  startDate: string;
  endDate: string;
  grossProductSales: number;
  netOrderValue: number;
  deliveredRevenue: number;
  validOrdersCount: number;
  averageOrderValue: number;
  showroomSalesRevenue: number;
  combinedStoreRevenue: number;
}

export interface OrderStatusBreakdown {
  totalOrders: number;
  pending: number;
  confirmed: number;
  processing: number;
  dispatched: number;
  outForDelivery: number;
  delivered: number;
  cancelled: number;
  failedDeliveries: number;
  returned: number;
  refunded: number;
  pickupOrders: number;
  deliveryOrders: number;
  codOrders: number;
}

export interface SalesTrendPoint {
  bucketDate: string;
  label: string;
  onlineRevenue: number;
  deliveredRevenue: number;
  showroomRevenue: number;
  validOrders: number;
  cancelledOrders: number;
}

export interface SalesOrdersAnalyticsPayload {
  granularity: AnalyticsGranularity;
  startDate: string;
  endDate: string;
  current: SalesCurrentMetrics;
  previous: SalesPreviousMetrics;
  statusBreakdown: OrderStatusBreakdown;
  trends: SalesTrendPoint[];
}

export interface ProductPerformanceItem {
  productId: string | null;
  name: string;
  sku: string;
  categoryName: string;
  brandName: string;
  unitsSold: number;
  revenue: number;
  asp: number;
  currentStock: number;
}

export interface CategorySalesItem {
  categoryId: string | null;
  categoryName: string;
  unitsSold: number;
  orderCount: number;
  revenue: number;
  sharePercent: number;
}

export interface BrandSalesItem {
  brandId: string | null;
  brandName: string;
  unitsSold: number;
  orderCount: number;
  revenue: number;
  sharePercent: number;
}

export interface SlowMovingItem {
  productId: string;
  name: string;
  sku: string;
  categoryName: string;
  brandName: string;
  stockQty: number;
  unitsSold30d: number;
  daysListed: number;
  tiedRetailValue: number;
}

export interface ProductTrendPoint {
  bucketDate: string;
  label: string;
  unitsSold: number;
  revenue: number;
}

export interface ProductsAnalyticsPayload {
  summary: {
    totalUnitsSold: number;
    totalProductRevenue: number;
    averageSellingPrice: number;
    activeSkusSold: number;
  };
  topByQuantity: ProductPerformanceItem[];
  topByRevenue: ProductPerformanceItem[];
  categories: CategorySalesItem[];
  brands: BrandSalesItem[];
  slowMoving: {
    hasSufficientHistory: boolean;
    storeHistoryDays: number;
    minRequiredDays: number;
    eligibleSkuCount: number;
    items: SlowMovingItem[];
  };
  productTrend: ProductTrendPoint[];
}

export interface InventoryWarningItem {
  productId: string;
  name: string;
  sku: string;
  categoryName: string;
  brandName: string;
  stockQty: number;
  lowStockThreshold: number;
  sellingPrice: number;
  costPrice: number | null;
  status: string;
}

export interface InventoryMovementReasonSummary {
  reason: string;
  movementCount: number;
  netDelta: number;
  unitsAdded: number;
  unitsDeducted: number;
}

export interface InventoryMovementRow {
  id: string;
  productName: string;
  sku: string;
  delta: number;
  reason: string;
  stockBefore: number | null;
  stockAfter: number | null;
  note: string | null;
  createdAt: string;
}

export interface InventoryAnalyticsPayload {
  summary: {
    totalUnitsInStock: number;
    totalSkus: number;
    publishedSkus: number;
    lowStockCount: number;
    outOfStockCount: number;
    retailStockValue: number;
    costStockValue: number | null;
    costCoveredSkus: number;
  };
  warnings: InventoryWarningItem[];
  channelComparison: {
    onlineUnits: number;
    onlineRevenue: number;
    showroomUnits: number;
    showroomRevenue: number;
    totalUnits: number;
    totalRevenue: number;
  };
  movementsByReason: InventoryMovementReasonSummary[];
  recentMovements: InventoryMovementRow[];
}

export interface CustomerTrendPoint {
  bucketDate: string;
  label: string;
  newCustomers: number;
  returningCustomers: number;
  guestOrders: number;
  registeredOrders: number;
}

export interface CustomersAnalyticsPayload {
  summary: {
    totalUniqueBuyers: number;
    newCustomers: number;
    returningCustomers: number;
    guestOrders: number;
    guestRevenue: number;
    registeredOrders: number;
    registeredRevenue: number;
    averageOrderValue: number;
    repeatBuyersCount: number;
    repeatPurchaseRate: number;
    newRegisteredSignups: number;
  };
  trends: CustomerTrendPoint[];
}

export interface AdminAnalyticsDashboardData {
  filters: AnalyticsFilterState;
  filterOptions: AnalyticsFilterOptions;
  salesOrders: SalesOrdersAnalyticsPayload;
  products: ProductsAnalyticsPayload;
  inventory: InventoryAnalyticsPayload;
  customers: CustomersAnalyticsPayload;
  generatedAtIso: string;
  loadError: string | null;
}
