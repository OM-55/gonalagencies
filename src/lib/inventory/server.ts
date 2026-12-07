import "server-only";

import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface AdminInventoryProductItem {
  id: string;
  name: string;
  sku: string;
  modelNumber: string | null;
  brandName: string;
  categoryName: string;
  sellingPrice: number;
  status: "draft" | "published" | "archived";
  stockQty: number;
  lowStockThreshold: number;
  allowBackorder: boolean;
  updatedAt: string | null;
}

export interface InStoreSaleRecord {
  id: string;
  productId: string | null;
  productTitle: string;
  sku: string;
  brandName: string;
  quantity: number;
  catalogueUnitPrice: number;
  saleAmount: number;
  customerName: string | null;
  invoiceRef: string | null;
  note: string | null;
  soldByEmail: string | null;
  soldAt: string;
}

export interface InventoryMovementRecord {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  delta: number;
  reason: string;
  stockBefore: number | null;
  stockAfter: number | null;
  note: string | null;
  actorEmail: string | null;
  createdAt: string;
}

export interface AdminInventoryPageData {
  products: AdminInventoryProductItem[];
  sales: InStoreSaleRecord[];
  movements: InventoryMovementRecord[];
}

export interface AdminOpsDashboardMetrics {
  ordersAwaitingDispatch: number;
  ordersOutForDelivery: number;
  ordersDelivered: number;
  ordersFailedDelivery: number;
  pickupOrdersAwaitingCollection: number;
  lowStockCount: number;
  outOfStockCount: number;
  recentInStoreSales: InStoreSaleRecord[];
  recentAdjustments: InventoryMovementRecord[];
}

export async function getAdminInventoryData(): Promise<AdminInventoryPageData> {
  if (!isSupabaseConfigured()) {
    return { products: [], sales: [], movements: [] };
  }

  const supabase = await createSupabaseServerClient();

  const [productsRes, salesRes, movementsRes, profilesRes] = await Promise.all([
    supabase
      .from("products")
      .select(
        `id, name, sku, model_number, brand_name_snapshot, selling_price, status,
         brands(name),
         categories(name),
         inventory(stock_qty, low_stock_threshold, allow_backorder, updated_at)`
      )
      .order("name", { ascending: true }),
    supabase
      .from("in_store_sales")
      .select("*")
      .order("sold_at", { ascending: false })
      .limit(40),
    supabase
      .from("inventory_movements")
      .select(
        "id, product_id, delta, reason, stock_before, stock_after, note, actor_id, created_at"
      )
      .order("created_at", { ascending: false })
      .limit(50),
    supabase.from("profiles").select("id, email"),
  ]);

  const emailById = new Map<string, string>(
    (profilesRes.data ?? []).map((p) => [p.id, p.email])
  );

  const products: AdminInventoryProductItem[] = (productsRes.data ?? []).map(
    (p) => {
      const brandRel = Array.isArray(p.brands) ? p.brands[0] : p.brands;
      const catRel = Array.isArray(p.categories)
        ? p.categories[0]
        : p.categories;
      const invRel = Array.isArray(p.inventory) ? p.inventory[0] : p.inventory;

      return {
        id: p.id,
        name: p.name,
        sku: p.sku,
        modelNumber: p.model_number,
        brandName: brandRel?.name || p.brand_name_snapshot || "Appliance",
        categoryName: catRel?.name || "Category",
        sellingPrice: Number(p.selling_price ?? 0),
        status: p.status as AdminInventoryProductItem["status"],
        stockQty: invRel?.stock_qty ?? 0,
        lowStockThreshold: invRel?.low_stock_threshold ?? 3,
        allowBackorder: Boolean(invRel?.allow_backorder),
        updatedAt: invRel?.updated_at ?? null,
      };
    }
  );

  const productById = new Map(products.map((p) => [p.id, p]));

  const sales: InStoreSaleRecord[] = (salesRes.data ?? []).map((s) => ({
    id: s.id,
    productId: s.product_id,
    productTitle: s.product_title_snapshot,
    sku: s.sku_snapshot,
    brandName: s.brand_name_snapshot ?? "",
    quantity: Number(s.quantity),
    catalogueUnitPrice: Number(s.catalogue_unit_price ?? 0),
    saleAmount: Number(s.sale_amount ?? 0),
    customerName: s.customer_name,
    invoiceRef: s.invoice_ref,
    note: s.note,
    soldByEmail: s.sold_by_email ?? (s.sold_by ? emailById.get(s.sold_by) ?? null : null),
    soldAt: s.sold_at,
  }));

  const movements: InventoryMovementRecord[] = (movementsRes.data ?? []).map(
    (m) => {
      const prod = productById.get(m.product_id);
      return {
        id: m.id,
        productId: m.product_id,
        productName: prod?.name ?? "Product",
        sku: prod?.sku ?? "N/A",
        delta: Number(m.delta),
        reason: m.reason,
        stockBefore:
          m.stock_before !== null && m.stock_before !== undefined
            ? Number(m.stock_before)
            : null,
        stockAfter:
          m.stock_after !== null && m.stock_after !== undefined
            ? Number(m.stock_after)
            : null,
        note: m.note ?? null,
        actorEmail: m.actor_id ? emailById.get(m.actor_id) ?? null : null,
        createdAt: m.created_at,
      };
    }
  );

  return { products, sales, movements };
}

/**
 * Operational metrics for the Admin Overview Dashboard (streamed via Suspense).
 */
export async function getAdminOpsDashboardMetrics(): Promise<AdminOpsDashboardMetrics> {
  if (!isSupabaseConfigured()) {
    return {
      ordersAwaitingDispatch: 0,
      ordersOutForDelivery: 0,
      ordersDelivered: 0,
      ordersFailedDelivery: 0,
      pickupOrdersAwaitingCollection: 0,
      lowStockCount: 0,
      outOfStockCount: 0,
      recentInStoreSales: [],
      recentAdjustments: [],
    };
  }

  const supabase = await createSupabaseServerClient();

  const [ordersRes, invRes, salesRes, movementsRes, productsRes, profilesRes] =
    await Promise.all([
      supabase
        .from("orders")
        .select(
          "id, order_status, fulfillment_type, order_deliveries(delivery_status)"
        ),
      supabase
        .from("inventory")
        .select("stock_qty, low_stock_threshold"),
      supabase
        .from("in_store_sales")
        .select("*")
        .order("sold_at", { ascending: false })
        .limit(5),
      supabase
        .from("inventory_movements")
        .select(
          "id, product_id, delta, reason, stock_before, stock_after, note, actor_id, created_at"
        )
        .order("created_at", { ascending: false })
        .limit(6),
      supabase.from("products").select("id, name, sku"),
      supabase.from("profiles").select("id, email"),
    ]);

  let ordersAwaitingDispatch = 0;
  let ordersOutForDelivery = 0;
  let ordersDelivered = 0;
  let ordersFailedDelivery = 0;
  let pickupOrdersAwaitingCollection = 0;

  for (const row of ordersRes.data ?? []) {
    const status = String(row.order_status ?? "");
    const fulfillment =
      row.fulfillment_type === "store_pickup" ? "store_pickup" : "delivery";
    const delRel = Array.isArray(row.order_deliveries)
      ? row.order_deliveries[0]
      : row.order_deliveries;
    const delStatus = delRel?.delivery_status ?? null;

    if (status === "delivered" || delStatus === "delivered" || delStatus === "picked_up") {
      ordersDelivered += 1;
    } else if (status === "delivery_failed" || delStatus === "failed_attempt") {
      ordersFailedDelivery += 1;
    } else if (fulfillment === "store_pickup") {
      if (!["cancelled", "returned", "refunded"].includes(status)) {
        pickupOrdersAwaitingCollection += 1;
      }
    } else if (status === "out_for_delivery" || delStatus === "out_for_delivery") {
      ordersOutForDelivery += 1;
    } else if (["placed", "confirmed", "processing"].includes(status)) {
      ordersAwaitingDispatch += 1;
    }
  }

  let lowStockCount = 0;
  let outOfStockCount = 0;
  for (const inv of invRes.data ?? []) {
    const qty = Number(inv.stock_qty ?? 0);
    const threshold = Number(inv.low_stock_threshold ?? 3);
    if (qty <= 0) outOfStockCount += 1;
    else if (qty <= threshold) lowStockCount += 1;
  }

  const productById = new Map(
    (productsRes.data ?? []).map((p) => [p.id, { name: p.name, sku: p.sku }])
  );
  const emailById = new Map(
    (profilesRes.data ?? []).map((p) => [p.id, p.email])
  );

  const recentInStoreSales: InStoreSaleRecord[] = (salesRes.data ?? []).map(
    (s) => ({
      id: s.id,
      productId: s.product_id,
      productTitle: s.product_title_snapshot,
      sku: s.sku_snapshot,
      brandName: s.brand_name_snapshot ?? "",
      quantity: Number(s.quantity),
      catalogueUnitPrice: Number(s.catalogue_unit_price ?? 0),
      saleAmount: Number(s.sale_amount ?? 0),
      customerName: s.customer_name,
      invoiceRef: s.invoice_ref,
      note: s.note,
      soldByEmail:
        s.sold_by_email ?? (s.sold_by ? emailById.get(s.sold_by) ?? null : null),
      soldAt: s.sold_at,
    })
  );

  const recentAdjustments: InventoryMovementRecord[] = (
    movementsRes.data ?? []
  ).map((m) => {
    const prod = productById.get(m.product_id);
    return {
      id: m.id,
      productId: m.product_id,
      productName: prod?.name ?? "Product",
      sku: prod?.sku ?? "N/A",
      delta: Number(m.delta),
      reason: m.reason,
      stockBefore:
        m.stock_before !== null && m.stock_before !== undefined
          ? Number(m.stock_before)
          : null,
      stockAfter:
        m.stock_after !== null && m.stock_after !== undefined
          ? Number(m.stock_after)
          : null,
      note: m.note ?? null,
      actorEmail: m.actor_id ? emailById.get(m.actor_id) ?? null : null,
      createdAt: m.created_at,
    };
  });

  return {
    ordersAwaitingDispatch,
    ordersOutForDelivery,
    ordersDelivered,
    ordersFailedDelivery,
    pickupOrdersAwaitingCollection,
    lowStockCount,
    outOfStockCount,
    recentInStoreSales,
    recentAdjustments,
  };
}
