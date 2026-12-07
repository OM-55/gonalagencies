import "server-only";

import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";
import {
  verifyGuestTrackingTokenHash,
  verifyPhoneMatchConstantTime,
} from "@/lib/checkout/guest-security";
import type { OrderStatus, PaymentStatus } from "./constants";
import type {
  DeliveryPricingSource,
  DispatchMode,
  FulfillmentType,
  OrderDeliveryStatus,
} from "@/lib/delivery/types";

export interface OrderDeliveryRecord {
  fulfillmentType: FulfillmentType;
  deliveryStatus: OrderDeliveryStatus;
  assignedToName: string | null;
  assignedToPhone: string | null;
  dispatchMode: DispatchMode | null;
  trackingReference: string | null;
  scheduledDate: string | null;
  scheduledSlot: string | null;
  dispatchedAt: string | null;
  deliveredAt: string | null;
  failedAt: string | null;
  failureReason: string | null;
  attemptCount: number;
  internalNotes: string | null;
  updatedAt: string | null;
}

export interface ShippingAddressSnapshot {
  addressId?: string;
  label?: string;
  recipientName?: string;
  phone?: string;
  line1?: string;
  line2?: string | null;
  landmark?: string | null;
  city?: string;
  state?: string;
  pincode?: string;
}

export interface OrderItemRecord {
  id: string;
  productId: string | null;
  productTitle: string;
  sku: string;
  imageUrl: string | null;
  unitPrice: number;
  unitMrp: number;
  quantity: number;
  lineTotal: number;
}

export interface OrderStatusHistoryRecord {
  id: string;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  note: string | null;
  actorId: string | null;
  createdAt: string;
}

export interface OrderPaymentRecord {
  id: string;
  provider: string;
  providerOrderId: string | null;
  providerPaymentId: string | null;
  amount: number;
  currency: string;
  status: string;
  verifiedAt: string | null;
  createdAt: string;
}

export interface OrderSummaryRecord {
  id: string;
  orderNumber: string;
  userId: string | null;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  shippingAddress: ShippingAddressSnapshot;
  subtotal: number;
  discountAmount: number;
  deliveryFee: number;
  totalAmount: number;
  paymentMethod: string;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  fulfillmentType: FulfillmentType;
  deliveryPricingSource: DeliveryPricingSource;
  deliveryZoneName: string | null;
  customDeliveryNote: string | null;
  inventoryState: "none" | "deducted" | "restocked";
  restockedAt: string | null;
  delivery: OrderDeliveryRecord | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  itemCount: number;
  items: OrderItemRecord[];
}

export interface OrderDetailRecord extends OrderSummaryRecord {
  history: OrderStatusHistoryRecord[];
  payments: OrderPaymentRecord[];
}

interface RawDeliveryRow {
  fulfillment_type?: FulfillmentType | null;
  delivery_status?: OrderDeliveryStatus | null;
  assigned_to_name?: string | null;
  assigned_to_phone?: string | null;
  dispatch_mode?: DispatchMode | null;
  tracking_reference?: string | null;
  scheduled_date?: string | null;
  scheduled_slot?: string | null;
  dispatched_at?: string | null;
  delivered_at?: string | null;
  failed_at?: string | null;
  failure_reason?: string | null;
  attempt_count?: number | null;
  internal_notes?: string | null;
  updated_at?: string | null;
}

interface RawOrderRow {
  id: string;
  order_number: string;
  user_id: string | null;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  shipping_address_snapshot: ShippingAddressSnapshot | null;
  subtotal: number | string;
  discount_amount: number | string;
  delivery_fee: number | string;
  total_amount: number | string;
  payment_method: string;
  payment_status: PaymentStatus;
  order_status: OrderStatus;
  fulfillment_type?: FulfillmentType | null;
  delivery_pricing_source?: DeliveryPricingSource | null;
  delivery_zone_name?: string | null;
  custom_delivery_note?: string | null;
  inventory_state?: "none" | "deducted" | "restocked" | null;
  restocked_at?: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  order_deliveries?: RawDeliveryRow | RawDeliveryRow[] | null;
  delivery?: RawDeliveryRow | null;
  order_items?: {
    id: string;
    product_id: string | null;
    product_title_snapshot: string;
    sku_snapshot: string;
    image_url_snapshot: string | null;
    unit_price: number | string;
    unit_mrp: number | string;
    quantity: number;
    line_total: number | string;
  }[];
  order_status_history?: {
    id: string;
    from_status: OrderStatus | null;
    to_status: OrderStatus;
    note: string | null;
    actor_id: string | null;
    created_at: string;
  }[];
  payments?: {
    id: string;
    provider: string;
    provider_order_id: string | null;
    provider_payment_id: string | null;
    amount: number | string;
    currency: string;
    status: string;
    verified_at: string | null;
    created_at: string;
  }[];
}

function mapOrderRow(row: RawOrderRow): OrderDetailRecord {
  const items: OrderItemRecord[] = (row.order_items ?? []).map((item) => ({
    id: item.id,
    productId: item.product_id,
    productTitle: item.product_title_snapshot,
    sku: item.sku_snapshot,
    imageUrl: item.image_url_snapshot,
    unitPrice: Number(item.unit_price),
    unitMrp: Number(item.unit_mrp),
    quantity: item.quantity,
    lineTotal: Number(item.line_total),
  }));

  const history: OrderStatusHistoryRecord[] = [
    ...(row.order_status_history ?? []),
  ]
    .sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    )
    .map((entry) => ({
      id: entry.id,
      fromStatus: entry.from_status,
      toStatus: entry.to_status,
      note: entry.note,
      actorId: entry.actor_id,
      createdAt: entry.created_at,
    }));

  const payments: OrderPaymentRecord[] = (row.payments ?? []).map((p) => ({
    id: p.id,
    provider: p.provider,
    providerOrderId: p.provider_order_id,
    providerPaymentId: p.provider_payment_id,
    amount: Number(p.amount),
    currency: p.currency,
    status: p.status,
    verifiedAt: p.verified_at,
    createdAt: p.created_at,
  }));

  const rawDelRel = Array.isArray(row.order_deliveries)
    ? row.order_deliveries[0]
    : row.order_deliveries;
  const rawDelivery = rawDelRel ?? row.delivery ?? null;
  const fulfillmentType: FulfillmentType =
    row.fulfillment_type === "store_pickup" ||
    rawDelivery?.fulfillment_type === "store_pickup"
      ? "store_pickup"
      : "delivery";

  const delivery: OrderDeliveryRecord | null = rawDelivery
    ? {
        fulfillmentType,
        deliveryStatus:
          rawDelivery.delivery_status ??
          (fulfillmentType === "store_pickup"
            ? "awaiting_pickup_prep"
            : "pending_dispatch"),
        assignedToName: rawDelivery.assigned_to_name ?? null,
        assignedToPhone: rawDelivery.assigned_to_phone ?? null,
        dispatchMode: rawDelivery.dispatch_mode ?? null,
        trackingReference: rawDelivery.tracking_reference ?? null,
        scheduledDate: rawDelivery.scheduled_date ?? null,
        scheduledSlot: rawDelivery.scheduled_slot ?? null,
        dispatchedAt: rawDelivery.dispatched_at ?? null,
        deliveredAt: rawDelivery.delivered_at ?? null,
        failedAt: rawDelivery.failed_at ?? null,
        failureReason: rawDelivery.failure_reason ?? null,
        attemptCount: Number(rawDelivery.attempt_count ?? 0),
        internalNotes: rawDelivery.internal_notes ?? null,
        updatedAt: rawDelivery.updated_at ?? null,
      }
    : null;

  return {
    id: row.id,
    orderNumber: row.order_number,
    userId: row.user_id,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    customerEmail: row.customer_email,
    shippingAddress: row.shipping_address_snapshot ?? {},
    subtotal: Number(row.subtotal),
    discountAmount: Number(row.discount_amount),
    deliveryFee: Number(row.delivery_fee),
    totalAmount: Number(row.total_amount),
    paymentMethod: row.payment_method,
    paymentStatus: row.payment_status,
    orderStatus: row.order_status,
    fulfillmentType,
    deliveryPricingSource:
      row.delivery_pricing_source ??
      (fulfillmentType === "store_pickup" ? "pickup" : "area_rate"),
    deliveryZoneName: row.delivery_zone_name ?? null,
    customDeliveryNote: row.custom_delivery_note ?? null,
    inventoryState: row.inventory_state ?? "deducted",
    restockedAt: row.restocked_at ?? null,
    delivery,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    itemCount: items.reduce((sum, i) => sum + i.quantity, 0),
    items,
    history,
    payments,
  };
}

const ORDER_LIST_SELECT = `
  id, order_number, user_id, customer_name, customer_phone, customer_email,
  shipping_address_snapshot, subtotal, discount_amount, delivery_fee, total_amount,
  payment_method, payment_status, order_status, fulfillment_type,
  delivery_pricing_source, delivery_zone_name, custom_delivery_note,
  inventory_state, restocked_at, notes, created_at, updated_at,
  order_items(id, product_id, product_title_snapshot, sku_snapshot, image_url_snapshot, unit_price, unit_mrp, quantity, line_total)
`;

const ADMIN_ORDER_LIST_SELECT = `
  ${ORDER_LIST_SELECT},
  order_deliveries(fulfillment_type, delivery_status, assigned_to_name, assigned_to_phone, dispatch_mode, tracking_reference, scheduled_date, scheduled_slot, dispatched_at, delivered_at, failed_at, failure_reason, attempt_count, internal_notes, updated_at)
`;

const ORDER_DETAIL_SELECT = `
  ${ORDER_LIST_SELECT},
  order_status_history(id, from_status, to_status, note, actor_id, created_at),
  payments(id, provider, provider_order_id, provider_payment_id, amount, currency, status, verified_at, created_at)
`;

const ADMIN_ORDER_DETAIL_SELECT = `
  ${ADMIN_ORDER_LIST_SELECT},
  order_status_history(id, from_status, to_status, note, actor_id, created_at),
  payments(id, provider, provider_order_id, provider_payment_id, amount, currency, status, verified_at, created_at)
`;

/**
 * Customer order history (strictly scoped to `userId` + PostgreSQL RLS).
 */
export async function getCustomerOrders(
  userId: string
): Promise<OrderSummaryRecord[]> {
  if (!isSupabaseConfigured()) return [];

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("orders")
    .select(ORDER_LIST_SELECT)
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error || !data) return [];
  return (data as RawOrderRow[]).map(mapOrderRow);
}

/**
 * Customer single order detail (strictly scoped to `userId` + PostgreSQL RLS).
 */
export async function getCustomerOrderByNumber(
  userId: string,
  orderNumber: string
): Promise<OrderDetailRecord | null> {
  if (!isSupabaseConfigured() || !orderNumber.trim()) return null;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("orders")
    .select(ORDER_DETAIL_SELECT)
    .eq("user_id", userId)
    .eq("order_number", orderNumber.trim())
    .maybeSingle();

  if (error || !data) return null;
  return mapOrderRow(data as RawOrderRow);
}

/**
 * Admin order list (uses authenticated admin's RLS JWT — `public.is_admin()`).
 */
export async function getAdminOrders(filters?: {
  status?: string;
  paymentStatus?: string;
  fulfillment?: string;
  deliveryFilter?: string;
  q?: string;
}): Promise<OrderSummaryRecord[]> {
  if (!isSupabaseConfigured()) return [];

  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("orders")
    .select(ADMIN_ORDER_LIST_SELECT)
    .order("created_at", { ascending: false })
    .limit(120);

  if (filters?.status && filters.status !== "all") {
    query = query.eq("order_status", filters.status);
  }
  if (filters?.paymentStatus && filters.paymentStatus !== "all") {
    query = query.eq("payment_status", filters.paymentStatus);
  }
  if (
    filters?.fulfillment === "delivery" ||
    filters?.fulfillment === "store_pickup"
  ) {
    query = query.eq("fulfillment_type", filters.fulfillment);
  }

  const { data, error } = await query;
  if (error || !data) return [];

  let orders = (data as RawOrderRow[]).map(mapOrderRow);

  if (filters?.deliveryFilter === "awaiting_dispatch") {
    orders = orders.filter(
      (o) =>
        o.fulfillmentType === "delivery" &&
        ["placed", "confirmed", "processing"].includes(o.orderStatus)
    );
  } else if (filters?.deliveryFilter === "out_for_delivery") {
    orders = orders.filter(
      (o) =>
        o.orderStatus === "out_for_delivery" ||
        o.delivery?.deliveryStatus === "out_for_delivery"
    );
  } else if (filters?.deliveryFilter === "failed") {
    orders = orders.filter(
      (o) =>
        o.orderStatus === "delivery_failed" ||
        o.delivery?.deliveryStatus === "failed_attempt"
    );
  } else if (filters?.deliveryFilter === "pickup_awaiting") {
    orders = orders.filter(
      (o) =>
        o.fulfillmentType === "store_pickup" &&
        !["delivered", "cancelled", "returned", "refunded"].includes(
          o.orderStatus
        )
    );
  }

  if (filters?.q && filters.q.trim()) {
    const needle = filters.q.trim().toLowerCase();
    orders = orders.filter(
      (o) =>
        o.orderNumber.toLowerCase().includes(needle) ||
        o.customerName.toLowerCase().includes(needle) ||
        o.customerPhone.toLowerCase().includes(needle) ||
        (o.customerEmail?.toLowerCase().includes(needle) ?? false)
    );
  }

  return orders;
}

/**
 * Admin single order detail (uses authenticated admin's RLS JWT — `public.is_admin()`).
 */
export async function getAdminOrderById(
  orderId: string
): Promise<OrderDetailRecord | null> {
  if (!isSupabaseConfigured()) return null;
  if (!/^[0-9a-fA-F-]{36}$/.test(orderId)) return null;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("orders")
    .select(ADMIN_ORDER_DETAIL_SELECT)
    .eq("id", orderId)
    .maybeSingle();

  if (error || !data) return null;
  return mapOrderRow(data as RawOrderRow);
}

interface RawServerOrderRow extends RawOrderRow {
  guest_access_token_hash?: string | null;
}

/**
 * Verifies a guest order using the HttpOnly tracking token cookie (constant-time SHA-256 check).
 * Returns null if order does not exist, belongs to a registered user, or token does not match.
 */
export async function getVerifiedGuestOrderByToken(
  orderNumber: string,
  rawToken: string | null | undefined
): Promise<OrderDetailRecord | null> {
  if (!isSupabaseConfigured() || !orderNumber.trim() || !rawToken) return null;

  const serviceClient = createSupabaseServiceClient();
  const { data, error } = await serviceClient.rpc(
    "get_order_for_server_verification",
    { p_order_number: orderNumber.trim() }
  );

  if (error || !data) return null;
  const row = data as RawServerOrderRow;

  // Never expose a registered customer's order via guest token lookup
  if (row.user_id !== null) return null;

  if (!verifyGuestTrackingTokenHash(rawToken, row.guest_access_token_hash)) {
    return null;
  }

  return mapOrderRow(row);
}

/**
 * Verifies a guest (or customer) order lookup via Order Number + 10-digit Mobile Number.
 * Constant-time phone comparison; returns null on any mismatch to prevent enumeration.
 */
export async function getVerifiedOrderByNumberAndPhone(
  orderNumber: string,
  providedPhone: string
): Promise<{ order: OrderDetailRecord; isGuestOrder: boolean } | null> {
  if (!isSupabaseConfigured() || !orderNumber.trim() || !providedPhone.trim()) {
    return null;
  }

  const serviceClient = createSupabaseServiceClient();
  const { data, error } = await serviceClient.rpc(
    "get_order_for_server_verification",
    { p_order_number: orderNumber.trim() }
  );

  if (error || !data) return null;
  const row = data as RawServerOrderRow;

  if (!verifyPhoneMatchConstantTime(providedPhone, row.customer_phone)) {
    return null;
  }

  return {
    order: mapOrderRow(row),
    isGuestOrder: row.user_id === null,
  };
}
