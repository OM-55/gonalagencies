import "server-only";

import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  AdminAnalyticsDashboardData,
  AnalyticsFilterOptions,
  AnalyticsFilterState,
  CustomersAnalyticsPayload,
  InventoryAnalyticsPayload,
  ProductsAnalyticsPayload,
  SalesOrdersAnalyticsPayload,
} from "./types";

function emptySalesOrders(
  filters: AnalyticsFilterState
): SalesOrdersAnalyticsPayload {
  return {
    granularity: filters.granularity,
    startDate: filters.startDate,
    endDate: filters.endDate,
    current: {
      grossProductSales: 0,
      mrpSavings: 0,
      discounts: 0,
      deliveryCharges: 0,
      netOrderValue: 0,
      deliveredRevenue: 0,
      validOrdersCount: 0,
      totalOrdersCount: 0,
      averageOrderValue: 0,
      showroomSalesRevenue: 0,
      showroomSalesUnits: 0,
      showroomSalesCount: 0,
      combinedStoreRevenue: 0,
      codCollectedAmount: 0,
      codCollectedCount: 0,
      codOutstandingAmount: 0,
      codOutstandingCount: 0,
      cancelledOrderValue: 0,
      cancelledOrderCount: 0,
      refundedOrderValue: 0,
      refundedOrderCount: 0,
      partialRefundCount: 0,
      estimatedGrossProfit: null,
      costCoveredRevenue: 0,
      costCoveredUnits: 0,
      totalValidUnits: 0,
    },
    previous: {
      startDate: filters.startDate,
      endDate: filters.endDate,
      grossProductSales: 0,
      netOrderValue: 0,
      deliveredRevenue: 0,
      validOrdersCount: 0,
      averageOrderValue: 0,
      showroomSalesRevenue: 0,
      combinedStoreRevenue: 0,
    },
    statusBreakdown: {
      totalOrders: 0,
      pending: 0,
      confirmed: 0,
      processing: 0,
      dispatched: 0,
      outForDelivery: 0,
      delivered: 0,
      cancelled: 0,
      failedDeliveries: 0,
      returned: 0,
      refunded: 0,
      pickupOrders: 0,
      deliveryOrders: 0,
      codOrders: 0,
    },
    trends: [],
  };
}

function emptyProducts(): ProductsAnalyticsPayload {
  return {
    summary: {
      totalUnitsSold: 0,
      totalProductRevenue: 0,
      averageSellingPrice: 0,
      activeSkusSold: 0,
    },
    topByQuantity: [],
    topByRevenue: [],
    categories: [],
    brands: [],
    slowMoving: {
      hasSufficientHistory: false,
      storeHistoryDays: 0,
      minRequiredDays: 30,
      eligibleSkuCount: 0,
      items: [],
    },
    productTrend: [],
  };
}

function emptyInventory(): InventoryAnalyticsPayload {
  return {
    summary: {
      totalUnitsInStock: 0,
      totalSkus: 0,
      publishedSkus: 0,
      lowStockCount: 0,
      outOfStockCount: 0,
      retailStockValue: 0,
      costStockValue: null,
      costCoveredSkus: 0,
    },
    warnings: [],
    channelComparison: {
      onlineUnits: 0,
      onlineRevenue: 0,
      showroomUnits: 0,
      showroomRevenue: 0,
      totalUnits: 0,
      totalRevenue: 0,
    },
    movementsByReason: [],
    recentMovements: [],
  };
}

function emptyCustomers(): CustomersAnalyticsPayload {
  return {
    summary: {
      totalUniqueBuyers: 0,
      newCustomers: 0,
      returningCustomers: 0,
      guestOrders: 0,
      guestRevenue: 0,
      registeredOrders: 0,
      registeredRevenue: 0,
      averageOrderValue: 0,
      repeatBuyersCount: 0,
      repeatPurchaseRate: 0,
      newRegisteredSignups: 0,
    },
    trends: [],
  };
}

function num(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function nullableNum(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/**
 * Loads all 4 server-aggregated M11 BI RPCs + filter options strictly under the
 * authenticated Owner/Manager JWT (`public.is_owner_or_manager()`).
 * Zero raw transaction histories or customer PII are sent to the client.
 */
export async function getAdminAnalyticsDashboardData(
  filters: AnalyticsFilterState
): Promise<AdminAnalyticsDashboardData> {
  const generatedAtIso = new Date().toISOString();
  const emptyOptions: AnalyticsFilterOptions = {
    categories: [],
    brands: [],
    products: [],
  };

  if (!isSupabaseConfigured()) {
    return {
      filters,
      filterOptions: emptyOptions,
      salesOrders: emptySalesOrders(filters),
      products: emptyProducts(),
      inventory: emptyInventory(),
      customers: emptyCustomers(),
      generatedAtIso,
      loadError: "Supabase is not configured in this environment.",
    };
  }

  const supabase = await createSupabaseServerClient();

  const [
    salesRes,
    productsRes,
    inventoryRes,
    customersRes,
    catsRes,
    brandsRes,
    prodsOptRes,
  ] = await Promise.all([
    supabase.rpc("get_analytics_sales_orders_rpc", {
      p_start_date: filters.startDate,
      p_end_date: filters.endDate,
      p_granularity: filters.granularity,
      p_status: filters.status || null,
      p_fulfillment: filters.fulfillment || null,
      p_category_id: filters.categoryId || null,
      p_brand_id: filters.brandId || null,
    }),
    supabase.rpc("get_analytics_products_rpc", {
      p_start_date: filters.startDate,
      p_end_date: filters.endDate,
      p_category_id: filters.categoryId || null,
      p_brand_id: filters.brandId || null,
      p_status: filters.status || null,
      p_fulfillment: filters.fulfillment || null,
      p_product_id: filters.productId || null,
      p_granularity: filters.granularity,
    }),
    supabase.rpc("get_analytics_inventory_rpc", {
      p_start_date: filters.startDate,
      p_end_date: filters.endDate,
    }),
    supabase.rpc("get_analytics_customers_rpc", {
      p_start_date: filters.startDate,
      p_end_date: filters.endDate,
      p_granularity: filters.granularity,
    }),
    supabase
      .from("categories")
      .select("id, name")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
    supabase
      .from("brands")
      .select("id, name")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
    supabase
      .from("products")
      .select("id, name, sku")
      .neq("status", "archived")
      .order("name", { ascending: true })
      .limit(200),
  ]);

  const firstError =
    salesRes.error?.message ||
    productsRes.error?.message ||
    inventoryRes.error?.message ||
    customersRes.error?.message ||
    null;

  const filterOptions: AnalyticsFilterOptions = {
    categories: (catsRes.data ?? []).map((c) => ({ id: c.id, name: c.name })),
    brands: (brandsRes.data ?? []).map((b) => ({ id: b.id, name: b.name })),
    products: (prodsOptRes.data ?? []).map((p) => ({
      id: p.id,
      name: p.name,
      meta: p.sku,
    })),
  };

  // Normalize Sales & Orders RPC output
  const rawSales = (salesRes.data ?? null) as Record<string, unknown> | null;
  const salesOrders = rawSales
    ? (() => {
        const c = (rawSales.current ?? {}) as Record<string, unknown>;
        const p = (rawSales.previous ?? {}) as Record<string, unknown>;
        const sb = (rawSales.statusBreakdown ?? {}) as Record<string, unknown>;
        const trendsRaw = Array.isArray(rawSales.trends)
          ? (rawSales.trends as Record<string, unknown>[])
          : [];
        return {
          granularity: filters.granularity,
          startDate: String(rawSales.startDate ?? filters.startDate),
          endDate: String(rawSales.endDate ?? filters.endDate),
          current: {
            grossProductSales: num(c.grossProductSales),
            mrpSavings: num(c.mrpSavings),
            discounts: num(c.discounts),
            deliveryCharges: num(c.deliveryCharges),
            netOrderValue: num(c.netOrderValue),
            deliveredRevenue: num(c.deliveredRevenue),
            validOrdersCount: num(c.validOrdersCount),
            totalOrdersCount: num(c.totalOrdersCount),
            averageOrderValue: num(c.averageOrderValue),
            showroomSalesRevenue: num(c.showroomSalesRevenue),
            showroomSalesUnits: num(c.showroomSalesUnits),
            showroomSalesCount: num(c.showroomSalesCount),
            combinedStoreRevenue: num(c.combinedStoreRevenue),
            codCollectedAmount: num(c.codCollectedAmount),
            codCollectedCount: num(c.codCollectedCount),
            codOutstandingAmount: num(c.codOutstandingAmount),
            codOutstandingCount: num(c.codOutstandingCount),
            cancelledOrderValue: num(c.cancelledOrderValue),
            cancelledOrderCount: num(c.cancelledOrderCount),
            refundedOrderValue: num(c.refundedOrderValue),
            refundedOrderCount: num(c.refundedOrderCount),
            partialRefundCount: num(c.partialRefundCount),
            estimatedGrossProfit: nullableNum(c.estimatedGrossProfit),
            costCoveredRevenue: num(c.costCoveredRevenue),
            costCoveredUnits: num(c.costCoveredUnits),
            totalValidUnits: num(c.totalValidUnits),
          },
          previous: {
            startDate: String(p.startDate ?? filters.startDate),
            endDate: String(p.endDate ?? filters.endDate),
            grossProductSales: num(p.grossProductSales),
            netOrderValue: num(p.netOrderValue),
            deliveredRevenue: num(p.deliveredRevenue),
            validOrdersCount: num(p.validOrdersCount),
            averageOrderValue: num(p.averageOrderValue),
            showroomSalesRevenue: num(p.showroomSalesRevenue),
            combinedStoreRevenue: num(p.combinedStoreRevenue),
          },
          statusBreakdown: {
            totalOrders: num(sb.totalOrders),
            pending: num(sb.pending),
            confirmed: num(sb.confirmed),
            processing: num(sb.processing),
            dispatched: num(sb.dispatched),
            outForDelivery: num(sb.outForDelivery),
            delivered: num(sb.delivered),
            cancelled: num(sb.cancelled),
            failedDeliveries: num(sb.failedDeliveries),
            returned: num(sb.returned),
            refunded: num(sb.refunded),
            pickupOrders: num(sb.pickupOrders),
            deliveryOrders: num(sb.deliveryOrders),
            codOrders: num(sb.codOrders),
          },
          trends: trendsRaw.map((t) => ({
            bucketDate: String(t.bucketDate ?? ""),
            label: String(t.label ?? ""),
            onlineRevenue: num(t.onlineRevenue),
            deliveredRevenue: num(t.deliveredRevenue),
            showroomRevenue: num(t.showroomRevenue),
            validOrders: num(t.validOrders),
            cancelledOrders: num(t.cancelledOrders),
          })),
        } satisfies SalesOrdersAnalyticsPayload;
      })()
    : emptySalesOrders(filters);

  // Normalize Products RPC output
  const rawProd = (productsRes.data ?? null) as Record<string, unknown> | null;
  const products: ProductsAnalyticsPayload = rawProd
    ? (() => {
        const s = (rawProd.summary ?? {}) as Record<string, unknown>;
        const sm = (rawProd.slowMoving ?? {}) as Record<string, unknown>;
        const mapItem = (i: Record<string, unknown>) => ({
          productId: i.productId ? String(i.productId) : null,
          name: String(i.name ?? "Product"),
          sku: String(i.sku ?? "N/A"),
          categoryName: String(i.categoryName ?? "Uncategorized"),
          brandName: String(i.brandName ?? "Unbranded"),
          unitsSold: num(i.unitsSold),
          revenue: num(i.revenue),
          asp: num(i.asp),
          currentStock: num(i.currentStock),
        });
        return {
          summary: {
            totalUnitsSold: num(s.totalUnitsSold),
            totalProductRevenue: num(s.totalProductRevenue),
            averageSellingPrice: num(s.averageSellingPrice),
            activeSkusSold: num(s.activeSkusSold),
          },
          topByQuantity: Array.isArray(rawProd.topByQuantity)
            ? (rawProd.topByQuantity as Record<string, unknown>[]).map(mapItem)
            : [],
          topByRevenue: Array.isArray(rawProd.topByRevenue)
            ? (rawProd.topByRevenue as Record<string, unknown>[]).map(mapItem)
            : [],
          categories: Array.isArray(rawProd.categories)
            ? (rawProd.categories as Record<string, unknown>[]).map((c) => ({
                categoryId: c.categoryId ? String(c.categoryId) : null,
                categoryName: String(c.categoryName ?? "Uncategorized"),
                unitsSold: num(c.unitsSold),
                orderCount: num(c.orderCount),
                revenue: num(c.revenue),
                sharePercent: num(c.sharePercent),
              }))
            : [],
          brands: Array.isArray(rawProd.brands)
            ? (rawProd.brands as Record<string, unknown>[]).map((b) => ({
                brandId: b.brandId ? String(b.brandId) : null,
                brandName: String(b.brandName ?? "Unbranded"),
                unitsSold: num(b.unitsSold),
                orderCount: num(b.orderCount),
                revenue: num(b.revenue),
                sharePercent: num(b.sharePercent),
              }))
            : [],
          slowMoving: {
            hasSufficientHistory: Boolean(sm.hasSufficientHistory),
            storeHistoryDays: num(sm.storeHistoryDays),
            minRequiredDays: num(sm.minRequiredDays || 30),
            eligibleSkuCount: num(sm.eligibleSkuCount),
            items: Array.isArray(sm.items)
              ? (sm.items as Record<string, unknown>[]).map((x) => ({
                  productId: String(x.productId ?? ""),
                  name: String(x.name ?? ""),
                  sku: String(x.sku ?? ""),
                  categoryName: String(x.categoryName ?? "Uncategorized"),
                  brandName: String(x.brandName ?? "Unbranded"),
                  stockQty: num(x.stockQty),
                  unitsSold30d: num(x.unitsSold30d),
                  daysListed: num(x.daysListed),
                  tiedRetailValue: num(x.tiedRetailValue),
                }))
              : [],
          },
          productTrend: Array.isArray(rawProd.productTrend)
            ? (rawProd.productTrend as Record<string, unknown>[]).map((t) => ({
                bucketDate: String(t.bucketDate ?? ""),
                label: String(t.label ?? ""),
                unitsSold: num(t.unitsSold),
                revenue: num(t.revenue),
              }))
            : [],
        };
      })()
    : emptyProducts();

  // Normalize Inventory RPC output
  const rawInv = (inventoryRes.data ?? null) as Record<string, unknown> | null;
  const inventory: InventoryAnalyticsPayload = rawInv
    ? (() => {
        const s = (rawInv.summary ?? {}) as Record<string, unknown>;
        const ch = (rawInv.channelComparison ?? {}) as Record<string, unknown>;
        return {
          summary: {
            totalUnitsInStock: num(s.totalUnitsInStock),
            totalSkus: num(s.totalSkus),
            publishedSkus: num(s.publishedSkus),
            lowStockCount: num(s.lowStockCount),
            outOfStockCount: num(s.outOfStockCount),
            retailStockValue: num(s.retailStockValue),
            costStockValue: nullableNum(s.costStockValue),
            costCoveredSkus: num(s.costCoveredSkus),
          },
          warnings: Array.isArray(rawInv.warnings)
            ? (rawInv.warnings as Record<string, unknown>[]).map((w) => ({
                productId: String(w.productId ?? ""),
                name: String(w.name ?? ""),
                sku: String(w.sku ?? ""),
                categoryName: String(w.categoryName ?? "Uncategorized"),
                brandName: String(w.brandName ?? "Unbranded"),
                stockQty: num(w.stockQty),
                lowStockThreshold: num(w.lowStockThreshold),
                sellingPrice: num(w.sellingPrice),
                costPrice: nullableNum(w.costPrice),
                status: String(w.status ?? "published"),
              }))
            : [],
          channelComparison: {
            onlineUnits: num(ch.onlineUnits),
            onlineRevenue: num(ch.onlineRevenue),
            showroomUnits: num(ch.showroomUnits),
            showroomRevenue: num(ch.showroomRevenue),
            totalUnits: num(ch.totalUnits),
            totalRevenue: num(ch.totalRevenue),
          },
          movementsByReason: Array.isArray(rawInv.movementsByReason)
            ? (rawInv.movementsByReason as Record<string, unknown>[]).map(
                (m) => ({
                  reason: String(m.reason ?? "manual_adjustment"),
                  movementCount: num(m.movementCount),
                  netDelta: num(m.netDelta),
                  unitsAdded: num(m.unitsAdded),
                  unitsDeducted: num(m.unitsDeducted),
                })
              )
            : [],
          recentMovements: Array.isArray(rawInv.recentMovements)
            ? (rawInv.recentMovements as Record<string, unknown>[]).map(
                (m) => ({
                  id: String(m.id ?? ""),
                  productName: String(m.productName ?? "Product"),
                  sku: String(m.sku ?? "N/A"),
                  delta: num(m.delta),
                  reason: String(m.reason ?? ""),
                  stockBefore: nullableNum(m.stockBefore),
                  stockAfter: nullableNum(m.stockAfter),
                  note: m.note ? String(m.note) : null,
                  createdAt: String(m.createdAt ?? ""),
                })
              )
            : [],
        };
      })()
    : emptyInventory();

  // Normalize Customers RPC output
  const rawCust = (customersRes.data ?? null) as Record<string, unknown> | null;
  const customers: CustomersAnalyticsPayload = rawCust
    ? (() => {
        const s = (rawCust.summary ?? {}) as Record<string, unknown>;
        return {
          summary: {
            totalUniqueBuyers: num(s.totalUniqueBuyers),
            newCustomers: num(s.newCustomers),
            returningCustomers: num(s.returningCustomers),
            guestOrders: num(s.guestOrders),
            guestRevenue: num(s.guestRevenue),
            registeredOrders: num(s.registeredOrders),
            registeredRevenue: num(s.registeredRevenue),
            averageOrderValue: num(s.averageOrderValue),
            repeatBuyersCount: num(s.repeatBuyersCount),
            repeatPurchaseRate: num(s.repeatPurchaseRate),
            newRegisteredSignups: num(s.newRegisteredSignups),
          },
          trends: Array.isArray(rawCust.trends)
            ? (rawCust.trends as Record<string, unknown>[]).map((t) => ({
                bucketDate: String(t.bucketDate ?? ""),
                label: String(t.label ?? ""),
                newCustomers: num(t.newCustomers),
                returningCustomers: num(t.returningCustomers),
                guestOrders: num(t.guestOrders),
                registeredOrders: num(t.registeredOrders),
              }))
            : [],
        };
      })()
    : emptyCustomers();

  return {
    filters,
    filterOptions,
    salesOrders,
    products,
    inventory,
    customers,
    generatedAtIso,
    loadError: firstError,
  };
}
